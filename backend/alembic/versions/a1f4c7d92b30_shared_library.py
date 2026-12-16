"""the community library

Revision ID: a1f4c7d92b30
Revises: c8e2d3f4a5b6
Create Date: 2026-12-16 09:32:00.000000
"""

from __future__ import annotations

from collections.abc import Sequence

import sqlalchemy as sa
from alembic import op


revision: str = 'a1f4c7d92b30'
down_revision: str | None = 'c8e2d3f4a5b6'
branch_labels: str | Sequence[str] | None = None
depends_on: str | Sequence[str] | None = None


def upgrade() -> None:
    op.create_table(
        'shared_items',
        sa.Column('id', sa.String(length=24), nullable=False),
        sa.Column('owner_id', sa.Uuid(), nullable=False),
        sa.Column('type', sa.String(length=16), nullable=False),
        sa.Column('gym_id', sa.String(length=32), nullable=True),
        sa.Column('src', sa.String(length=80), nullable=True),
        sa.Column('title', sa.String(length=60), nullable=False),
        sa.Column('desc', sa.String(length=500), nullable=False),
        sa.Column('lang', sa.String(length=16), nullable=False),
        sa.Column('payload', sa.JSON(), nullable=False),
        sa.Column('media', sa.JSON(), nullable=False),
        sa.Column('version', sa.Integer(), nullable=False),
        sa.Column('rev', sa.Integer(), nullable=False),
        sa.Column('status', sa.String(length=12), nullable=False),
        sa.Column('imports', sa.Integer(), nullable=False),
        sa.Column('importers', sa.JSON(), nullable=False),
        sa.Column('copies', sa.JSON(), nullable=False),
        sa.Column('reports', sa.JSON(), nullable=False),
        sa.Column('consent', sa.JSON(), nullable=True),
        sa.Column('mod', sa.JSON(), nullable=True),
        sa.Column('created_at', sa.DateTime(timezone=True), nullable=False),
        sa.Column('updated_at', sa.DateTime(timezone=True), nullable=False),
        sa.ForeignKeyConstraint(['owner_id'], ['users.id'],
                                name=op.f('fk_shared_items_owner_id_users'), ondelete='CASCADE'),
        sa.PrimaryKeyConstraint('id', name=op.f('pk_shared_items')),
    )
    op.create_index(op.f('ix_shared_items_owner_id'), 'shared_items', ['owner_id'], unique=False)
    op.create_index(op.f('ix_shared_items_status'), 'shared_items', ['status'], unique=False)

    op.create_table(
        'share_bans',
        sa.Column('user_id', sa.Uuid(), nullable=False),
        sa.Column('banned', sa.Boolean(), nullable=False),
        sa.Column('reason', sa.String(length=300), nullable=False),
        sa.Column('by_id', sa.Uuid(), nullable=True),
        sa.Column('at', sa.DateTime(timezone=True), nullable=False),
        sa.Column('created_at', sa.DateTime(timezone=True), nullable=False),
        sa.Column('updated_at', sa.DateTime(timezone=True), nullable=False),
        sa.ForeignKeyConstraint(['user_id'], ['users.id'],
                                name=op.f('fk_share_bans_user_id_users'), ondelete='CASCADE'),
        sa.ForeignKeyConstraint(['by_id'], ['users.id'],
                                name=op.f('fk_share_bans_by_id_users'), ondelete='SET NULL'),
        sa.PrimaryKeyConstraint('user_id', name=op.f('pk_share_bans')),
    )

    op.create_table(
        'share_blocked_media',
        sa.Column('hash', sa.String(length=64), nullable=False),
        sa.Column('at', sa.DateTime(timezone=True), nullable=False),
        sa.PrimaryKeyConstraint('hash', name=op.f('pk_share_blocked_media')),
    )


def downgrade() -> None:
    op.drop_table('share_blocked_media')
    op.drop_table('share_bans')
    op.drop_index(op.f('ix_shared_items_status'), table_name='shared_items')
    op.drop_index(op.f('ix_shared_items_owner_id'), table_name='shared_items')
    op.drop_table('shared_items')
