"""Treating doctor and lab results: who sees and changes what, through the API and directly in the database."""
import uuid

import pytest
from conftest import ORIGIN, signup
from fastapi.testclient import TestClient
from sqlalchemy import create_engine, text

from saulyq.models import User
from saulyq.security import hash_password

PASSWORD = "doctor password 1"
LAB = {"takenOn": "2026-11-20", "values": {"glucose": 5.4, "alt": 52, "creatinine": 88}, "note": "АЛТ немного выше нормы"}


def browser(app) -> TestClient:
    return TestClient(app, base_url="http://127.0.0.1", headers={"Origin": ORIGIN})


@pytest.fixture
def make_doctor(app):
    def make(login: str, name: str) -> tuple[TestClient, str, str]:
        with app.state.sessions() as session:
            user = User(username=login, password_hash=hash_password(PASSWORD), role="doctor", full_name=name, specialty="Терапевт")
            session.add(user)
            session.commit()
            doctor_id = str(user.id)
        client = browser(app)
        r = client.post("/api/auth/login", json={"username": login, "password": PASSWORD})
        assert r.status_code == 200 and r.json()["user"] == {"username": login, "role": "doctor", "fullName": name}
        return client, r.json()["csrf"], doctor_id
    return make


def patient(app, login: str) -> tuple[TestClient, str, str]:
    client = browser(app)
    csrf = signup(client, login)
    me = client.get("/api/auth/me").json()["user"]
    assert me["role"] == "patient"
    return client, csrf, login


def choose(client, csrf, doctor_id):
    return client.put("/api/care", json={"doctorId": doctor_id}, headers={"X-CSRF-Token": csrf})


def test_patient_chooses_doctor_who_then_adds_labs_the_patient_sees(app, make_doctor):
    ruslan, ruslan_csrf, ruslan_id = make_doctor("ruslan.tolegenov", "Руслан Толегенов")
    make_doctor("aigul.nurgalieva", "Айгуль Нургалиева")
    p, p_csrf, _ = patient(app, "patient-one")
    names = [d["fullName"] for d in p.get("/api/doctors").json()]
    assert names == ["Айгуль Нургалиева", "Руслан Толегенов"]
    assert p.get("/api/care").json() == {"doctor": None}
    assert choose(p, p_csrf, ruslan_id).json()["doctor"]["fullName"] == "Руслан Толегенов"
    assert p.get("/api/care").json()["doctor"]["id"] == ruslan_id

    patients = ruslan.get("/api/doctor/patients").json()
    assert [x["username"] for x in patients] == ["patient-one"]
    pid = patients[0]["id"]
    r = ruslan.post(f"/api/doctor/patients/{pid}/labs", json=LAB, headers={"X-CSRF-Token": ruslan_csrf})
    assert r.status_code == 201, r.text

    labs = p.get("/api/labs").json()
    assert len(labs) == 1 and labs[0]["values"] == LAB["values"] and labs[0]["note"] == LAB["note"]
    assert labs[0]["doctor"] == "Руслан Толегенов" and labs[0]["takenOn"] == "2026-11-20"
    assert ruslan.get(f"/api/doctor/patients/{pid}/labs").json()["results"][0]["mine"] is True


def test_other_doctor_and_other_patient_see_nothing(app, make_doctor):
    ruslan, ruslan_csrf, ruslan_id = make_doctor("ruslan.tolegenov", "Руслан Толегенов")
    aigul, aigul_csrf, _ = make_doctor("aigul.nurgalieva", "Айгуль Нургалиева")
    p, p_csrf, _ = patient(app, "patient-one")
    other, _, _ = patient(app, "patient-two")
    choose(p, p_csrf, ruslan_id)
    pid = ruslan.get("/api/doctor/patients").json()[0]["id"]
    ruslan.post(f"/api/doctor/patients/{pid}/labs", json=LAB, headers={"X-CSRF-Token": ruslan_csrf})

    assert aigul.get("/api/doctor/patients").json() == []
    assert aigul.get(f"/api/doctor/patients/{pid}/labs").status_code == 404
    assert aigul.post(f"/api/doctor/patients/{pid}/labs", json=LAB, headers={"X-CSRF-Token": aigul_csrf}).status_code == 404
    assert other.get("/api/labs").json() == []
    lab_id = p.get("/api/labs").json()[0]["id"]
    assert aigul.delete(f"/api/doctor/labs/{lab_id}", headers={"X-CSRF-Token": aigul_csrf}).status_code == 404
    assert len(p.get("/api/labs").json()) == 1


def test_changing_doctor_ends_the_old_doctors_access_but_keeps_results(app, make_doctor):
    ruslan, ruslan_csrf, ruslan_id = make_doctor("ruslan.tolegenov", "Руслан Толегенов")
    aigul, _, aigul_id = make_doctor("aigul.nurgalieva", "Айгуль Нургалиева")
    p, p_csrf, _ = patient(app, "patient-one")
    choose(p, p_csrf, ruslan_id)
    pid = ruslan.get("/api/doctor/patients").json()[0]["id"]
    ruslan.post(f"/api/doctor/patients/{pid}/labs", json=LAB, headers={"X-CSRF-Token": ruslan_csrf})

    choose(p, p_csrf, aigul_id)
    assert ruslan.get("/api/doctor/patients").json() == []
    assert ruslan.get(f"/api/doctor/patients/{pid}/labs").status_code == 404
    # The new doctor sees the patient's earlier results, but cannot delete someone else's entry.
    seen = aigul.get(f"/api/doctor/patients/{pid}/labs").json()["results"]
    assert len(seen) == 1 and seen[0]["mine"] is False and seen[0]["doctor"] == "Руслан Толегенов"
    assert len(p.get("/api/labs").json()) == 1

    assert p.delete("/api/care", headers={"X-CSRF-Token": p_csrf}).status_code == 204
    assert aigul.get("/api/doctor/patients").json() == []
    assert p.get("/api/care").json() == {"doctor": None} and len(p.get("/api/labs").json()) == 1


def test_doctor_deletes_own_entry(app, make_doctor):
    ruslan, ruslan_csrf, ruslan_id = make_doctor("ruslan.tolegenov", "Руслан Толегенов")
    p, p_csrf, _ = patient(app, "patient-one")
    choose(p, p_csrf, ruslan_id)
    pid = ruslan.get("/api/doctor/patients").json()[0]["id"]
    lab_id = ruslan.post(f"/api/doctor/patients/{pid}/labs", json=LAB, headers={"X-CSRF-Token": ruslan_csrf}).json()["id"]
    assert ruslan.delete(f"/api/doctor/labs/{lab_id}", headers={"X-CSRF-Token": "wrong"}).status_code == 403
    assert ruslan.delete(f"/api/doctor/labs/{lab_id}", headers={"X-CSRF-Token": ruslan_csrf}).status_code == 204
    assert p.get("/api/labs").json() == []


def test_roles_are_enforced(app, make_doctor):
    ruslan, ruslan_csrf, ruslan_id = make_doctor("ruslan.tolegenov", "Руслан Толегенов")
    p, p_csrf, _ = patient(app, "patient-one")
    other, other_csrf, _ = patient(app, "patient-two")
    choose(p, p_csrf, ruslan_id)
    pid = ruslan.get("/api/doctor/patients").json()[0]["id"]
    # A patient cannot act as a doctor, a doctor cannot pick a doctor, and only a doctor can be picked.
    assert p.get("/api/doctor/patients").status_code == 403
    assert p.post(f"/api/doctor/patients/{pid}/labs", json=LAB, headers={"X-CSRF-Token": p_csrf}).status_code == 403
    assert ruslan.get("/api/doctors").status_code == 403
    assert choose(ruslan, ruslan_csrf, ruslan_id).status_code == 403
    assert choose(other, other_csrf, pid).status_code == 404  # another patient is not a doctor
    assert choose(other, other_csrf, str(uuid.uuid4())).status_code == 404
    assert choose(p, "wrong", ruslan_id).status_code == 403
    assert ruslan.get("/api/state").status_code == 404  # a doctor has no diary


@pytest.mark.parametrize("bad", [
    {"values": {}},
    {"values": {"glucose": 5.4, "cholesterol_typo": 4}},
    {"values": {"glucose": 540}},  # a misplaced comma
    {"values": {"glucose": "5,4"}},
    {"takenOn": "2999-01-01"},
    {"note": "x" * 2001},
])
def test_lab_values_are_validated(app, make_doctor, bad):
    ruslan, ruslan_csrf, ruslan_id = make_doctor("ruslan.tolegenov", "Руслан Толегенов")
    p, p_csrf, _ = patient(app, "patient-one")
    choose(p, p_csrf, ruslan_id)
    pid = ruslan.get("/api/doctor/patients").json()[0]["id"]
    r = ruslan.post(f"/api/doctor/patients/{pid}/labs", json={**LAB, **bad}, headers={"X-CSRF-Token": ruslan_csrf})
    assert r.status_code == 422


def test_database_enforces_access_and_stores_values_encrypted(settings, admin, app, make_doctor):
    ruslan, ruslan_csrf, ruslan_id = make_doctor("ruslan.tolegenov", "Руслан Толегенов")
    _, _, aigul_id = make_doctor("aigul.nurgalieva", "Айгуль Нургалиева")
    p, p_csrf, _ = patient(app, "patient-one")
    choose(p, p_csrf, ruslan_id)
    pid = ruslan.get("/api/doctor/patients").json()[0]["id"]
    ruslan.post(f"/api/doctor/patients/{pid}/labs", json=LAB, headers={"X-CSRF-Token": ruslan_csrf})

    with admin.connect() as conn:
        raw = conn.execute(text("SELECT ciphertext FROM lab_results")).scalar_one()
    assert b"glucose" not in raw and "АЛТ".encode() not in raw

    engine = create_engine(settings.db_url())  # the app role, as the API uses it
    as_user = "SELECT set_config('app.user_id', :u, true)"
    with engine.begin() as conn:
        assert conn.execute(text("SELECT count(*) FROM lab_results")).scalar() == 0  # nobody set: nothing visible
        conn.execute(text(as_user), {"u": aigul_id})
        assert conn.execute(text("SELECT count(*) FROM lab_results")).scalar() == 0
        assert conn.execute(text("SELECT count(*) FROM care_links")).scalar() == 0
    with engine.begin() as conn:  # another doctor cannot attach themselves to the patient
        conn.execute(text(as_user), {"u": aigul_id})
        with pytest.raises(Exception, match="row-level security"):
            conn.execute(text("INSERT INTO care_links (patient_id, doctor_id, created_at) VALUES (:p, :d, now())"), {"p": pid, "d": aigul_id})
    with engine.begin() as conn:  # and cannot add a result for someone who is not their patient
        conn.execute(text(as_user), {"u": aigul_id})
        with pytest.raises(Exception, match="row-level security"):
            conn.execute(text("INSERT INTO lab_results (id, patient_id, doctor_id, taken_on, ciphertext, created_at) "
                              "VALUES (:i, :p, :d, '2026-01-01', '\\x00', now())"), {"i": str(uuid.uuid4()), "p": pid, "d": aigul_id})
    with engine.begin() as conn:  # the app role cannot edit a result at all
        conn.execute(text(as_user), {"u": ruslan_id})
        with pytest.raises(Exception, match="permission denied"):
            conn.execute(text("UPDATE lab_results SET taken_on = '2020-01-01'"))
    engine.dispose()
