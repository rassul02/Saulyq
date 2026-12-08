from datetime import UTC, datetime
from typing import Any

from fastapi import APIRouter, Depends, HTTPException, Request
from fastapi.responses import JSONResponse
from pydantic import BaseModel, Field
from sqlalchemy import select
from sqlalchemy.orm import Session as DB

from ..crypto import DataCipher
from ..database import set_owner
from ..deps import Auth, audit, cipher, current, db, writer
from ..models import Patient

router = APIRouter(prefix="/api/state")


class Document(BaseModel):
    """What the web app keeps: the diary (`saulyq.diary.v2`) and the family tree (`saulyq.family.v1`). The client validates both on read."""
    diary: dict[str, Any]
    family: dict[str, Any] | None = None


class Write(BaseModel):
    revision: int = Field(ge=0)
    data: Document


def _context(patient: Patient) -> str:
    # Authenticated context: a ciphertext copied to another patient's row will not decrypt.
    return f"saulyq:patient:{patient.id}:state"


def _patient(session: DB, auth: Auth, *, lock: bool = False) -> Patient:
    set_owner(session, auth.user.id)
    query = select(Patient).where(Patient.owner_id == auth.user.id)
    patient = session.execute(query.with_for_update() if lock else query).scalar_one_or_none()
    if patient is None:  # row-level security hides other people's rows, so this is never someone else's
        raise HTTPException(404, "no_patient")
    return patient


def _iso(patient: Patient) -> str:
    return patient.updated_at.astimezone(UTC).isoformat()


@router.get("")
def read(request: Request, auth: Auth = Depends(current), session: DB = Depends(db), box: DataCipher = Depends(cipher)):
    patient = _patient(session, auth)
    data = box.decrypt(patient.state_ciphertext, _context(patient)) if patient.state_ciphertext else None
    audit(session, request, "state_read", auth.user.id)
    session.commit()
    return {"revision": patient.revision, "updatedAt": _iso(patient), "data": data}


@router.put("")
def write(body: Write, request: Request, auth: Auth = Depends(writer), session: DB = Depends(db), box: DataCipher = Depends(cipher)):
    patient = _patient(session, auth, lock=True)
    if body.revision != patient.revision:
        current = patient.revision  # read before rollback: afterwards row-level security no longer shows the row
        session.rollback()
        return JSONResponse({"detail": "conflict", "revision": current}, status_code=409)
    patient.state_ciphertext = box.encrypt(body.data.model_dump(), _context(patient))
    patient.revision += 1
    patient.updated_at = datetime.now(UTC)
    audit(session, request, "state_write", auth.user.id)
    session.commit()
    return {"revision": patient.revision, "updatedAt": _iso(patient)}


@router.delete("", status_code=204)
def erase(request: Request, auth: Auth = Depends(writer), session: DB = Depends(db)):
    patient = _patient(session, auth, lock=True)
    patient.state_ciphertext = None
    patient.revision += 1
    patient.updated_at = datetime.now(UTC)
    audit(session, request, "state_delete", auth.user.id)
    session.commit()
