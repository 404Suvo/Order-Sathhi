from __future__ import annotations

import threading
from collections.abc import Generator

from sqlalchemy import create_engine, event, text
from sqlalchemy.orm import DeclarativeBase, Session, sessionmaker

from backend.config import get_settings


class Base(DeclarativeBase):
    """Declarative base for all OrderSaathi SQLAlchemy models."""


def _build_engine(database_url: str):
    connect_args = {"check_same_thread": False, "timeout": 15.0} if database_url.startswith("sqlite") else {}
    eng = create_engine(
        database_url,
        connect_args=connect_args,
        future=True,
        pool_pre_ping=True,
    )
    if database_url.startswith("sqlite"):

        @event.listens_for(eng, "connect")
        def _set_sqlite_pragma(dbapi_connection, _connection_record):
            cursor = dbapi_connection.cursor()
            cursor.execute("PRAGMA foreign_keys=ON;")
            cursor.execute("PRAGMA busy_timeout=5000;")
            cursor.execute("PRAGMA synchronous=NORMAL;")
            cursor.close()

    return eng


settings = get_settings()
engine = _build_engine(settings.effective_database_url)
SessionLocal = sessionmaker(bind=engine, autoflush=False, autocommit=False, expire_on_commit=False)

_INIT_LOCK = threading.Lock()
_DB_READY = False


def ensure_db_ready() -> None:
    """Idempotently initialize tables and seed synthetic demo records once per worker."""
    global _DB_READY
    if _DB_READY:
        return
    with _INIT_LOCK:
        if _DB_READY:
            return
        init_db()
        from backend.database.seed import seed_database

        db = SessionLocal()
        try:
            seed_database(db)
        finally:
            db.close()
        _DB_READY = True


def get_db() -> Generator[Session, None, None]:
    """FastAPI dependency yielding a scoped SQLAlchemy session."""
    ensure_db_ready()
    db = SessionLocal()
    try:
        yield db
    finally:
        db.close()


def _ensure_sqlite_message_columns(target_engine) -> None:
    """Idempotently add new Message columns to existing SQLite databases."""
    if not str(target_engine.url).startswith("sqlite"):
        return
    with target_engine.begin() as conn:
        conn.execute(text("PRAGMA journal_mode=WAL;"))
        cols = {row[1] for row in conn.execute(text("PRAGMA table_info(messages)")).fetchall()}
        migrations = [
            ("idempotency_key", "VARCHAR(128)"),
            ("content_hash", "VARCHAR(64)"),
            ("retry_count", "INTEGER NOT NULL DEFAULT 0"),
            ("error_message", "TEXT"),
        ]
        for col_name, col_ddl in migrations:
            if col_name not in cols:
                conn.execute(text(f"ALTER TABLE messages ADD COLUMN {col_name} {col_ddl}"))
        conn.execute(text("CREATE INDEX IF NOT EXISTS ix_messages_idempotency_key ON messages (idempotency_key)"))
        conn.execute(text("CREATE INDEX IF NOT EXISTS ix_messages_content_hash ON messages (content_hash)"))


def init_db() -> None:
    """Create database tables if they do not exist (migrations-ready base)."""
    # Import models so metadata is populated before create_all.
    from backend.models import models as _models  # noqa: F401

    Base.metadata.create_all(bind=engine)
    _ensure_sqlite_message_columns(engine)
