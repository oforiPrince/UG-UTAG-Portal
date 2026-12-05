"""Store email configuration and encrypted SMTP credentials.

Revision ID: 21c8f5b4a19d
Revises: k4p5o6l7l8s9
"""

from collections.abc import Sequence

import sqlalchemy as sa

from alembic import op

revision: str = "21c8f5b4a19d"
down_revision: str | Sequence[str] | None = "k4p5o6l7l8s9"
branch_labels: str | Sequence[str] | None = None
depends_on: str | Sequence[str] | None = None


def upgrade() -> None:
    op.create_table(
        "email_configuration",
        sa.Column("id", sa.Uuid(), primary_key=True),
        sa.Column("sender_email", sa.String(254), nullable=False),
        sa.Column("sender_name", sa.String(120), nullable=False),
        sa.Column("credentials_encrypted", sa.LargeBinary(), nullable=True),
    )


def downgrade() -> None:
    op.drop_table("email_configuration")
