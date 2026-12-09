# OrderSaathi — AI-Powered B2B Order Management Platform

**OrderSaathi** is a wholesaler-side B2B AI order management platform built for **Infer-a-thon (Track 1: Agentic Businesses in India)**. It converts informal multilingual retailer conversations (Bengali, Hindi, and English across text, voice notes, handwritten order photos, and PDF purchase orders) into structured, deterministically validated, human-approved wholesale orders.

> **Important Safety Principle**: The LLM and inference engines **never** independently invent stock, prices, or credit limits, and **never** commit financial transactions. All order approvals require explicit wholesaler confirmation and execute inside atomic database transactions.

---

## Live Deployment (Vercel)

- **Live Web App (Frontend)**: [https://ordersaathi-theta.vercel.app](https://ordersaathi-theta.vercel.app)
- **Backend API**: [https://ordersaathi-api.vercel.app](https://ordersaathi-api.vercel.app) · [API Docs (`/docs`)](https://ordersaathi-api.vercel.app/docs)

---

## Architecture Overview

- **Backend**: Python 3.13, FastAPI, Pydantic v2, SQLAlchemy 2.0 (SQLite), FastAPI WebSockets (`/ws/orders`).
- **AI & Inference**:
  - **Google Gemini (`google-genai`)**: `gemini-4-hydrogen` (structured order extraction via Interactions API JSON Schema, tool calling over 10 controlled backend tools, handwritten Vision OCR) and `gemini-3.5-transcribe` (voice note transcription).
  - **Superlinked SIE (`sie-sdk`)**:
    - `encode`: `BAAI/bge-m3` with persisted product catalogue embeddings in SQLite (reused across requests).
    - `score`: `Qwen/Qwen3-Reranker-0.6B` two-stage candidate reranking combined with deterministic attribute validation (`brand`, `variant`, `pack_size`, `unit`).
    - `extract`: `urchade/gliner_multi-v2.1` entity spans enrichment.
    - `guard`: Verified guard capability (`Qwen/Qwen3Guard-Gen-4B` or advertised guard model from `/v1/models`) paired with deterministic policy safeguards.
  - **Graceful Degradation**: When `GEMINI_API_KEY` or `SIE_API_KEY` are unset, SIE semantic matching transparently falls back to `local_fallback` (`fallback_local_lexical`), audio/image OCR explicitly report `PROVIDER_UNAVAILABLE` (never fabricating OCR/ASR), and guard logs clearly state `deterministic_local_policy_guard` rather than claiming SIE Guard ran. Digital PDF extraction runs locally via PyMuPDF.
- **Frontend**: Next.js 16 (App Router), TypeScript, Tailwind CSS v4, Lucide Icons, WebSocket live updates with REST polling fallback.

---

## Repository Layout

```
ordersaathi/
├── backend/
│   ├── main.py                # FastAPI entrypoint & lifespan seeding
│   ├── config.py              # Pydantic settings (.env)
│   ├── api/                   # REST + WebSocket routers (/api/v1/*, /ws/orders)
│   ├── database/              # SQLAlchemy engine, session, synthetic seeding
│   ├── models/                # 10 SQLAlchemy ORM tables
│   ├── schemas/               # Strict Pydantic request/response & extraction schemas
│   ├── services/              # sie_client, catalogue_matcher, extraction, guard, agent, multimodal, rules
│   ├── prompts/               # Extraction, OCR, and agent system prompts
│   ├── middleware/            # Request timing middleware
│   ├── utils/                 # File magic-byte, MIME, size & safe-path upload validation
│   └── tests/                 # Unit & end-to-end integration tests
├── frontend/
│   ├── app/                   # dashboard, inbox, orders, orders/[id], catalogue, retailers, approvals, agent-activity, simulator
│   ├── components/            # Modular UI components per domain
│   ├── hooks/                 # useOrderWebSocket (auto-reconnect + polling fallback)
│   ├── lib/                   # Typed API client & formatting helpers
│   └── types/                 # TypeScript interfaces
├── demo/
│   ├── retailers.json         # 5 synthetic Indian retailers (bn/hi/en, varied credit)
│   ├── catalogue.json         # 18 synthetic Indian FMCG SKUs & multilingual aliases
│   ├── voice/                 # Scenario 4 Hindi voice note (.wav)
│   ├── handwritten/           # Scenario 3 Bengali handwritten slip (.png)
│   ├── orders/                # Scenarios 1, 2, and Scenario 5 credit-limit PO (.pdf)
│   └── expected_results/      # Expected scenario assertions
├── .env.example
├── IMPLEMENTATION_STATUS.md
└── LICENSE
```

---

## Quick Start

### 1. Configure Environment Variables

Copy `.env.example` to `.env` (and optionally `frontend/.env.local.example` to `frontend/.env.local`):

```bash
cp .env.example .env
```

Add your real credentials to `.env` (never commit `.env`):
- `GEMINI_API_KEY` — Enables Gemini 4 Hydrogen extraction/agent/vision OCR and Gemini 3.5 Transcribe ASR.
- `SIE_API_KEY` — Enables Superlinked SIE Serverless (`https://api.superlinked.com`) Encode, Score, Extract, and Guard.

### 2. Run Backend (FastAPI)

```bash
pip install -r backend/requirements.txt
uvicorn backend.main:app --host 0.0.0.0 --port 8000 --reload
```

Backend API documentation is available at `http://localhost:8000/docs`, health check at `http://localhost:8000/api/v1/health`, and WebSocket stream at `ws://localhost:8000/ws/orders`.

### 3. Run Frontend (Next.js)

```bash
cd frontend
npm install
npm run dev
```

Open `http://localhost:3000`:
- Wholesaler views: `/dashboard`, `/inbox`, `/orders`, `/approvals`, `/catalogue`, `/retailers`, `/agent-activity`.
- Retailer-facing simulator (with 1-click Demo Scenarios 1–5): `/simulator`.

### 4. Run Backend Tests

```bash
python -m pytest backend/tests -v
```

Tests verify deterministic inventory/pricing/credit rules, file security validation, Pydantic bounded retries, guard blocking, atomic approval transactions & rollbacks, WebSocket broadcasting, SIE two-stage matching + embedding reuse, and all 5 mandatory demo scenarios. Live-provider tests in `backend/tests/test_live_providers.py` run automatically when `GEMINI_API_KEY` / `SIE_API_KEY` are set in the environment.
