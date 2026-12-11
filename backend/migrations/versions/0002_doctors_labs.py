"""Doctors, the patient's choice of a treating doctor, and lab results entered by that doctor.

Revision ID: 0002
Revises: 0001
"""
import sqlalchemy as sa
from alembic import op

revision = "0002"
down_revision = "0001"
branch_labels = None
depends_on = None

TS = sa.DateTime(timezone=True)
ME = "nullif(current_setting('app.user_id', true), '')::uuid"


def upgrade() -> None:
    # Doctor accounts are created by an administrator (scripts/create_doctor.py), never by sign-up.
    op.add_column("users", sa.Column("role", sa.String(16), nullable=False, server_default="patient"))
    op.add_column("users", sa.Column("full_name", sa.String(120), nullable=True))
    op.add_column("users", sa.Column("specialty", sa.String(120), nullable=True))
    op.create_check_constraint("users_role", "users", "role IN ('patient', 'doctor')")

    op.create_table(
        "care_links",  # one treating doctor per patient, chosen by the patient
        sa.Column("patient_id", sa.Uuid(), sa.ForeignKey("users.id", ondelete="CASCADE"), primary_key=True),
        sa.Column("doctor_id", sa.Uuid(), sa.ForeignKey("users.id", ondelete="CASCADE"), nullable=False, index=True),
        sa.Column("created_at", TS, nullable=False),
    )
    op.create_table(
        "lab_results",
        sa.Column("id", sa.Uuid(), primary_key=True),
        sa.Column("patient_id", sa.Uuid(), sa.ForeignKey("users.id", ondelete="CASCADE"), nullable=False, index=True),
        # The author; kept as NULL if the doctor's account is removed, so the patient keeps the result.
        sa.Column("doctor_id", sa.Uuid(), sa.ForeignKey("users.id", ondelete="SET NULL"), nullable=True),
        sa.Column("taken_on", sa.Date(), nullable=False),
        sa.Column("ciphertext", sa.LargeBinary(), nullable=False),  # values and the doctor's note, AES-GCM
        sa.Column("created_at", TS, nullable=False),
    )

    # Row-level security. The patient sees their link; the doctor sees links to themselves. Only the patient changes it.
    op.execute("ALTER TABLE care_links ENABLE ROW LEVEL SECURITY")
    op.execute(f"CREATE POLICY care_read ON care_links FOR SELECT USING (patient_id = {ME} OR doctor_id = {ME})")
    op.execute(f"CREATE POLICY care_insert ON care_links FOR INSERT WITH CHECK (patient_id = {ME})")
    op.execute(f"CREATE POLICY care_update ON care_links FOR UPDATE USING (patient_id = {ME}) WITH CHECK (patient_id = {ME})")
    op.execute(f"CREATE POLICY care_delete ON care_links FOR DELETE USING (patient_id = {ME})")

    # Lab results: the patient sees all of theirs; the current treating doctor sees the patient's results,
    # adds new ones and removes their own. A doctor the patient has left sees nothing.
    treating = f"EXISTS (SELECT 1 FROM care_links c WHERE c.patient_id = lab_results.patient_id AND c.doctor_id = {ME})"  # noqa: S608 (constant SQL, no input)
    op.execute("ALTER TABLE lab_results ENABLE ROW LEVEL SECURITY")
    op.execute(f"CREATE POLICY labs_read ON lab_results FOR SELECT USING (patient_id = {ME} OR {treating})")
    op.execute(f"CREATE POLICY labs_insert ON lab_results FOR INSERT WITH CHECK (doctor_id = {ME} AND {treating})")
    op.execute(f"CREATE POLICY labs_delete ON lab_results FOR DELETE USING (doctor_id = {ME} AND {treating})")
    # No UPDATE policy: a result is corrected by removing it and entering it again.

    op.execute("GRANT SELECT, INSERT, UPDATE, DELETE ON care_links TO saulyq_app")
    op.execute("GRANT SELECT, INSERT, DELETE ON lab_results TO saulyq_app")


def downgrade() -> None:
    op.drop_table("lab_results")
    op.drop_table("care_links")
    op.drop_constraint("users_role", "users")
    for column in ["specialty", "full_name", "role"]:
        op.drop_column("users", column)
