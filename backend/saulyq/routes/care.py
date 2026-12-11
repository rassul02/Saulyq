"""Treating doctor and lab results.

The patient chooses one treating doctor from the doctors' list (that is their consent to share lab results with them).
The treating doctor sees their patients' logins, enters lab results and sees the patient's results; nothing else of the
patient's records. Row-level security in PostgreSQL (migration 0002) enforces the same rules as these routes.
"""
import uuid
from datetime import UTC, date, datetime
from typing import Annotated

from fastapi import APIRouter, Depends, HTTPException, Request
from pydantic import BaseModel, Field, field_validator
from sqlalchemy import delete, select
from sqlalchemy.orm import Session as DB

from ..crypto import DataCipher
from ..database import set_owner
from ..deps import Auth, audit, cipher, current, db, writer
from ..models import CareLink, LabResult, User

router = APIRouter(prefix="/api")

# Biochemistry panel: code -> plausible bounds in the stated unit. Bounds only catch typing errors (a misplaced comma),
# they are not reference ranges; those, and names and units, are in the web app (src/labs/analytes.ts).
ANALYTES: dict[str, tuple[float, float]] = {
    "glucose": (0.5, 60),          # mmol/L
    "hba1c": (2, 25),              # %
    "cholesterol": (0.5, 30),      # mmol/L
    "ldl": (0.1, 25),              # mmol/L
    "hdl": (0.05, 10),             # mmol/L
    "triglycerides": (0.05, 60),   # mmol/L
    "alt": (0, 10000),             # U/L
    "ast": (0, 10000),             # U/L
    "ggt": (0, 5000),              # U/L
    "alp": (0, 5000),              # U/L
    "bilirubin": (0, 1000),        # µmol/L
    "protein": (10, 150),          # g/L
    "albumin": (5, 80),            # g/L
    "creatinine": (5, 3000),       # µmol/L
    "urea": (0.2, 100),            # mmol/L
    "uric_acid": (10, 2000),       # µmol/L
    "crp": (0, 1000),              # mg/L
    "potassium": (1, 12),          # mmol/L
    "sodium": (90, 200),           # mmol/L
    "iron": (0.5, 150),            # µmol/L
}


class NewLab(BaseModel):
    taken_on: date = Field(alias="takenOn")
    values: dict[str, float]
    note: Annotated[str, Field(max_length=2000)] = ""

    @field_validator("taken_on")
    @classmethod
    def not_future(cls, v: date) -> date:
        if v > datetime.now(UTC).date() or v.year < 1990:
            raise ValueError("takenOn: not in the future, not before 1990")
        return v

    @field_validator("values")
    @classmethod
    def known_values(cls, v: dict[str, float]) -> dict[str, float]:
        if not v:
            raise ValueError("values: at least one")
        for code, value in v.items():
            if code not in ANALYTES:
                raise ValueError(f"values: unknown analyte {code}")
            low, high = ANALYTES[code]
            if not low <= value <= high:
                raise ValueError(f"values: {code} out of range")
        return v


class Choice(BaseModel):
    doctor_id: uuid.UUID = Field(alias="doctorId")


def _doctor_view(user: User) -> dict:
    return {"id": str(user.id), "fullName": user.full_name or user.username, "specialty": user.specialty or ""}


def _require(auth: Auth, role: str) -> None:
    if auth.user.role != role:
        raise HTTPException(403, f"{role}_only")


def patient(auth: Auth = Depends(current)) -> Auth:
    _require(auth, "patient")
    return auth


def patient_writer(auth: Auth = Depends(writer)) -> Auth:
    _require(auth, "patient")
    return auth


def doctor(auth: Auth = Depends(current)) -> Auth:
    _require(auth, "doctor")
    return auth


def doctor_writer(auth: Auth = Depends(writer)) -> Auth:
    _require(auth, "doctor")
    return auth


def _context(result_id: uuid.UUID, patient_id: uuid.UUID) -> str:
    # Authenticated context: a ciphertext copied to another row or patient will not decrypt.
    return f"saulyq:lab:{result_id}:{patient_id}"


def _results(session: DB, box: DataCipher, patient_id: uuid.UUID, me: uuid.UUID) -> list[dict]:
    rows = session.execute(
        select(LabResult, User).outerjoin(User, User.id == LabResult.doctor_id)
        .where(LabResult.patient_id == patient_id).order_by(LabResult.taken_on.desc(), LabResult.created_at.desc())
    ).all()
    out = []
    for lab, author in rows:
        body = box.decrypt(lab.ciphertext, _context(lab.id, lab.patient_id))
        out.append({"id": str(lab.id), "takenOn": lab.taken_on.isoformat(), "values": body["values"], "note": body.get("note", ""),
                    "doctor": author.full_name or author.username if author else None, "mine": lab.doctor_id == me,
                    "createdAt": lab.created_at.astimezone(UTC).isoformat()})
    return out


# The patient's side.

@router.get("/doctors")
def doctors(auth: Auth = Depends(patient), session: DB = Depends(db)):
    rows = session.execute(select(User).where(User.role == "doctor").order_by(User.full_name, User.username)).scalars()
    return [_doctor_view(u) for u in rows]


@router.get("/care")
def my_doctor(auth: Auth = Depends(patient), session: DB = Depends(db)):
    set_owner(session, auth.user.id)
    row = session.execute(select(User).join(CareLink, CareLink.doctor_id == User.id)
                          .where(CareLink.patient_id == auth.user.id)).scalar_one_or_none()
    return {"doctor": _doctor_view(row) if row else None}


@router.put("/care")
def choose_doctor(body: Choice, request: Request, auth: Auth = Depends(patient_writer), session: DB = Depends(db)):
    chosen = session.get(User, body.doctor_id)
    if chosen is None or chosen.role != "doctor":
        raise HTTPException(404, "no_doctor")
    set_owner(session, auth.user.id)
    link = session.get(CareLink, auth.user.id)
    if link is None:
        session.add(CareLink(patient_id=auth.user.id, doctor_id=chosen.id))
    elif link.doctor_id != chosen.id:
        link.doctor_id, link.created_at = chosen.id, datetime.now(UTC)
    audit(session, request, "care_choose", auth.user.id)
    session.commit()
    return {"doctor": _doctor_view(chosen)}


@router.delete("/care", status_code=204)
def leave_doctor(request: Request, auth: Auth = Depends(patient_writer), session: DB = Depends(db)):
    set_owner(session, auth.user.id)
    session.execute(delete(CareLink).where(CareLink.patient_id == auth.user.id))
    audit(session, request, "care_leave", auth.user.id)
    session.commit()


@router.get("/labs")
def my_labs(request: Request, auth: Auth = Depends(patient), session: DB = Depends(db), box: DataCipher = Depends(cipher)):
    set_owner(session, auth.user.id)
    results = _results(session, box, auth.user.id, auth.user.id)
    audit(session, request, "labs_read", auth.user.id)
    session.commit()
    return results


# The doctor's side.

def _my_patient(session: DB, auth: Auth, patient_id: uuid.UUID) -> User:
    set_owner(session, auth.user.id)
    row = session.execute(select(User).join(CareLink, CareLink.patient_id == User.id)
                          .where(CareLink.patient_id == patient_id, CareLink.doctor_id == auth.user.id)).scalar_one_or_none()
    if row is None:  # not (or no longer) this doctor's patient
        raise HTTPException(404, "no_patient")
    return row


@router.get("/doctor/patients")
def my_patients(auth: Auth = Depends(doctor), session: DB = Depends(db)):
    set_owner(session, auth.user.id)
    rows = session.execute(select(User, CareLink.created_at).join(CareLink, CareLink.patient_id == User.id)
                           .where(CareLink.doctor_id == auth.user.id).order_by(User.username)).all()
    return [{"id": str(u.id), "username": u.username, "since": since.astimezone(UTC).isoformat()} for u, since in rows]


@router.get("/doctor/patients/{patient_id}/labs")
def patient_labs(patient_id: uuid.UUID, request: Request, auth: Auth = Depends(doctor), session: DB = Depends(db),
                 box: DataCipher = Depends(cipher)):
    person = _my_patient(session, auth, patient_id)
    results = _results(session, box, person.id, auth.user.id)
    audit(session, request, "labs_read_doctor", auth.user.id)
    session.commit()
    return {"patient": {"id": str(person.id), "username": person.username}, "results": results}


@router.post("/doctor/patients/{patient_id}/labs", status_code=201)
def add_lab(patient_id: uuid.UUID, body: NewLab, request: Request, auth: Auth = Depends(doctor_writer),
            session: DB = Depends(db), box: DataCipher = Depends(cipher)):
    person = _my_patient(session, auth, patient_id)
    lab = LabResult(id=uuid.uuid4(), patient_id=person.id, doctor_id=auth.user.id, taken_on=body.taken_on)
    lab.ciphertext = box.encrypt({"values": body.values, "note": body.note.strip()}, _context(lab.id, person.id))
    session.add(lab)
    audit(session, request, "lab_add", auth.user.id)
    session.commit()
    return {"id": str(lab.id)}


@router.delete("/doctor/labs/{lab_id}", status_code=204)
def remove_lab(lab_id: uuid.UUID, request: Request, auth: Auth = Depends(doctor_writer), session: DB = Depends(db)):
    set_owner(session, auth.user.id)
    # Row-level security lets a doctor delete only their own entries for a current patient.
    gone = session.execute(delete(LabResult).where(LabResult.id == lab_id, LabResult.doctor_id == auth.user.id)).rowcount
    if not gone:
        session.rollback()
        raise HTTPException(404, "no_result")
    audit(session, request, "lab_delete", auth.user.id)
    session.commit()
