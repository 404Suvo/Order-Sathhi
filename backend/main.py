from __future__ import annotations

import logging
from contextlib import asynccontextmanager

from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware

from backend.api import dashboard, demo, messages, orders, products, retailers, ws
from backend.config import get_settings
from backend.database.session import ensure_db_ready
from backend.middleware.logging_middleware import RequestTimingMiddleware

logging.basicConfig(
    level=logging.INFO,
    format="%(asctime)s [%(levelname)s] %(name)s: %(message)s",
)


@asynccontextmanager
async def lifespan(_app: FastAPI):
    ensure_db_ready()
    yield


def create_app() -> FastAPI:
    settings = get_settings()
    app = FastAPI(
        title=settings.app_name,
        version=settings.app_version,
        description="OrderSaathi — AI-Powered B2B Wholesale Order Management Platform",
        lifespan=lifespan,
    )

    app.add_middleware(
        CORSMiddleware,
        allow_origins=settings.cors_origin_list,
        allow_origin_regex=settings.cors_origin_regex.strip() or None,
        allow_credentials=True,
        allow_methods=["*"],
        allow_headers=["*"],
    )
    app.add_middleware(RequestTimingMiddleware)

    app.include_router(dashboard.router)
    app.include_router(demo.router)
    app.include_router(messages.router)
    app.include_router(retailers.router)
    app.include_router(products.router)
    app.include_router(orders.router)
    app.include_router(ws.router)

    @app.get("/")
    def root():
        return {
            "service": settings.app_name,
            "docs": "/docs",
            "health": "/api/v1/health",
            "websocket": "/ws/orders",
        }

    return app


app = create_app()
