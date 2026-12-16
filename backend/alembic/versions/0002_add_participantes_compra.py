"""add_participantes_compra

Revision ID: 0002_add_participantes_compra
Revises: 0001_initial_schema
Create Date: 2026-12-14 17:00:00

"""
from typing import Sequence, Union

from alembic import op
import sqlalchemy as sa
from sqlalchemy.dialects import postgresql

# revision identifiers, used by Alembic.
revision: str = "0002_add_participantes_compra"
down_revision: Union[str, Sequence[str], None] = "0001_initial_schema"
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def upgrade() -> None:
    op.create_table(
        "participantes_compra",
        sa.Column("lista_id", postgresql.UUID(as_uuid=True), nullable=False),
        sa.Column("usuario_id", postgresql.UUID(as_uuid=True), nullable=False),
        sa.Column(
            "iniciou_compra",
            sa.Boolean(),
            server_default=sa.text("false"),
            nullable=False,
        ),
        sa.Column(
            "criado_em",
            sa.DateTime(timezone=True),
            server_default=sa.text("now()"),
            nullable=False,
        ),
        sa.ForeignKeyConstraint(
            ["lista_id"],
            ["listas_compras.id"],
            name="fk_participantes_compra_lista_id_listas_compras",
            ondelete="CASCADE",
        ),
        sa.ForeignKeyConstraint(
            ["usuario_id"],
            ["perfis.id"],
            name="fk_participantes_compra_usuario_id_perfis",
            ondelete="CASCADE",
        ),
        sa.PrimaryKeyConstraint(
            "lista_id", "usuario_id", name="pk_participantes_compra"
        ),
    )
    op.create_index(
        "idx_participantes_compra_usuario_id",
        "participantes_compra",
        ["usuario_id", "lista_id"],
        unique=False,
    )

    # Backfill para eventuais listas que já estivessem em_andamento antes da migração
    op.execute(
        """
        INSERT INTO public.participantes_compra (lista_id, usuario_id, iniciou_compra, criado_em)
        SELECT id, criado_por, true, COALESCE(iniciada_em, now())
        FROM public.listas_compras
        WHERE status = 'em_andamento'
        ON CONFLICT (lista_id, usuario_id) DO NOTHING
        """
    )

    op.execute("ALTER TABLE public.participantes_compra ENABLE ROW LEVEL SECURITY")


def downgrade() -> None:
    op.drop_index(
        "idx_participantes_compra_usuario_id", table_name="participantes_compra"
    )
    op.drop_table("participantes_compra")
