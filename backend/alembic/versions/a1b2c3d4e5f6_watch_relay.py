"""watch relay and pairing codes

Revision ID: a1b2c3d4e5f6
Revises: c8e2d3f4a5b6
Create Date: 2026-12-16 18:40:00.000000

openGym's watch relay (app/modules/opengym_compat/watch.py): the mailbox a page and a
Zepp OS watch meet in, the watch links and pairing codes that reach it, and the phone's
pairing code. Four tables, all keyed to the user and dropped with the account.
"""

from __future__ import annotations

from collections.abc import Sequence

import sqlalchemy as sa
from alembic import op


revision: str = 'a1b2c3d4e5f6'
down_revision: str | None = 'c8e2d3f4a5b6'
branch_labels: str | Sequence[str] | None = None
depends_on: str | Sequence[str] | None = None


def upgrade() -> None:
    op.create_table(
        'opengym_watch_codes',
        sa.Column('h', sa.String(length=64), nullable=False),
        sa.Column('user_id', sa.Uuid(), nullable=False),
        sa.Column('expires_at', sa.DateTime(timezone=True), nullable=False),
        sa.Column('created_at', sa.DateTime(timezone=True), nullable=False),
        sa.Column('updated_at', sa.DateTime(timezone=True), nullable=False),
        sa.ForeignKeyConstraint(['user_id'], ['users.id'], ondelete='CASCADE'),
        sa.PrimaryKeyConstraint('h'),
    )
    op.create_index('ix_opengym_watch_codes_user_id', 'opengym_watch_codes', ['user_id'])

    op.create_table(
        'opengym_watch_links',
        sa.Column('id', sa.String(length=12), nullable=False),
        sa.Column('user_id', sa.Uuid(), nullable=False),
        sa.Column('sv', sa.String(length=64), nullable=False),
        sa.Column('h', sa.String(length=64), nullable=False),
        sa.Column('name', sa.String(length=40), nullable=False),
        sa.Column('seen_at', sa.DateTime(timezone=True), nullable=False),
        sa.Column('created_at', sa.DateTime(timezone=True), nullable=False),
        sa.Column('updated_at', sa.DateTime(timezone=True), nullable=False),
        sa.ForeignKeyConstraint(['user_id'], ['users.id'], ondelete='CASCADE'),
        sa.PrimaryKeyConstraint('id'),
        sa.UniqueConstraint('h'),
    )
    op.create_index('ix_opengym_watch_links_user_id', 'opengym_watch_links', ['user_id'])

    op.create_table(
        'opengym_watch_mailboxes',
        sa.Column('user_id', sa.Uuid(), nullable=False),
        sa.Column('snapshot', sa.Text(), nullable=True),
        sa.Column('snap_at', sa.DateTime(timezone=True), nullable=True),
        sa.Column('events', sa.JSON(), nullable=False),
        sa.Column('created_at', sa.DateTime(timezone=True), nullable=False),
        sa.Column('updated_at', sa.DateTime(timezone=True), nullable=False),
        sa.ForeignKeyConstraint(['user_id'], ['users.id'], ondelete='CASCADE'),
        sa.PrimaryKeyConstraint('user_id'),
    )

    op.create_table(
        'opengym_device_links',
        sa.Column('id', sa.String(length=12), nullable=False),
        sa.Column('user_id', sa.Uuid(), nullable=False),
        sa.Column('h', sa.String(length=64), nullable=False),
        sa.Column('expires_at', sa.DateTime(timezone=True), nullable=False),
        sa.Column('created_at', sa.DateTime(timezone=True), nullable=False),
        sa.Column('updated_at', sa.DateTime(timezone=True), nullable=False),
        sa.ForeignKeyConstraint(['user_id'], ['users.id'], ondelete='CASCADE'),
        sa.PrimaryKeyConstraint('id'),
        sa.UniqueConstraint('h'),
    )
    op.create_index('ix_opengym_device_links_user_id', 'opengym_device_links', ['user_id'])

    op.create_table(
        'opengym_pair_codes',
        sa.Column('h', sa.String(length=64), nullable=False),
        sa.Column('user_id', sa.Uuid(), nullable=False),
        sa.Column('expires_at', sa.DateTime(timezone=True), nullable=False),
        sa.Column('created_at', sa.DateTime(timezone=True), nullable=False),
        sa.Column('updated_at', sa.DateTime(timezone=True), nullable=False),
        sa.ForeignKeyConstraint(['user_id'], ['users.id'], ondelete='CASCADE'),
        sa.PrimaryKeyConstraint('h'),
    )
    op.create_index('ix_opengym_pair_codes_user_id', 'opengym_pair_codes', ['user_id'])


def downgrade() -> None:
    op.drop_index('ix_opengym_pair_codes_user_id', table_name='opengym_pair_codes')
    op.drop_table('opengym_pair_codes')
    op.drop_index('ix_opengym_device_links_user_id', table_name='opengym_device_links')
    op.drop_table('opengym_device_links')
    op.drop_table('opengym_watch_mailboxes')
    op.drop_index('ix_opengym_watch_links_user_id', table_name='opengym_watch_links')
    op.drop_table('opengym_watch_links')
    op.drop_index('ix_opengym_watch_codes_user_id', table_name='opengym_watch_codes')
    op.drop_table('opengym_watch_codes')
