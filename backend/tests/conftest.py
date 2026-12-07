from __future__ import annotations

import os
from pathlib import Path

import pytest
from fastapi.testclient import TestClient
from sqlalchemy import create_engine, event
from sqlalchemy.orm import sessionmaker

from backend.config import Settings
from backend.database.seed import seed_database
from backend.database.session import Base, get_db
from backend.main import create_app


@pytest.fixture()
def isolated_env(tmp_path: Path, monkeypatch):
    db_path = tmp_path / "test_ordersaathi.db"
    upload_dir = tmp_path / "uploads"
    upload_dir.mkdir(parents=True, exist_ok=True)

    monkeypatch.setenv("DATABASE_URL", f"sqlite:///{db_path.as_posix()}")
    monkeypatch.setenv("UPLOAD_DIR", str(upload_dir))
    monkeypatch.setenv("GEMINI_API_KEY", "")
    monkeypatch.setenv("SIE_API_KEY", "")
    monkeypatch.setenv("SIE_BASE_URL", "")

    from backend.config import get_settings
    from backend.database.session import _ensure_sqlite_message_columns
    from backend.services.gemini_client import reset_gemini_gateway_state

    reset_gemini_gateway_state()
    get_settings.cache_clear()
    settings = get_settings()

    engine = create_engine(settings.database_url, connect_args={"check_same_thread": False}, future=True)

    @event.listens_for(engine, "connect")
    def _fk(conn, _rec):
        cur = conn.cursor()
        cur.execute("PRAGMA foreign_keys=ON;")
        cur.close()

    TestingSessionLocal = sessionmaker(bind=engine, autoflush=False, autocommit=False, expire_on_commit=False)
    Base.metadata.create_all(bind=engine)
    _ensure_sqlite_message_columns(engine)

    db = TestingSessionLocal()
    seed_database(db)
    db.close()

    app = create_app()

    def override_get_db():
        s = TestingSessionLocal()
        try:
            yield s
        finally:
            s.close()

    app.dependency_overrides[get_db] = override_get_db

    with TestClient(app) as client:
        yield {
            "client": client,
            "session_factory": TestingSessionLocal,
            "settings": settings,
            "tmp_path": tmp_path,
        }

    get_settings.cache_clear()
