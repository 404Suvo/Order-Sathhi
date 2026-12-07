# OrderSaathi Implementation Status

Last Updated: 2026-12-05

## Repository Inspection Summary
- **Initial State**: Empty workspace (`Order Sathhi/`), Python 3.13.2 with `sie-sdk 0.11.6`, Node v24.15.0, npm 11.12.1, git.
- **Installed Stack**: FastAPI 0.165.2, Uvicorn, SQLAlchemy 2.1.10, Pydantic 2.14.4, `google-genai 3.7.0`, `sie-sdk 0.11.6`, PyMuPDF 2.2, ReportLab 5.1.3, pytest 9.2.0; Next.js 16.5.0, React 19.3.1, TypeScript, Tailwind CSS v4, Lucide icons.

## Completed Modules
- **Phase 1 — Foundation**:
  - `.env.example`, `frontend/.env.local.example`, `LICENSE`, `.gitignore`, `README.md`, `backend/requirements.txt`.
  - `backend/config.py`, `backend/database/session.py`, `backend/models/models.py` (10 SQLAlchemy tables: `Retailer`, `Product`, `ProductAlias`, `RetailerPricing`, `Message`, `Order`, `OrderItem`, `AuditLog`, `ApprovalLog`, `GuardLog`).
  - Synthetic Indian wholesale seed data: `demo/retailers.json` (5 retailers across `bn`, `hi`, `en`), `demo/catalogue.json` (18 FMCG SKUs + 68 multilingual aliases + retailer special pricing), `backend/database/seed.py`.
- **Phase 2 — Core Order Processing**:
  - `backend/services/language.py`: Bengali/Hindi/English script + Romanized Banglish/Hinglish detection & numeral/unit normalization preserving product cues.
  - `backend/services/extraction.py`: Structured extraction via Gemini Interactions API JSON Schema (`gemini-4-hydrogen`) + optional SIE Extract NER + bounded Pydantic retry + explicit `local_rule_fallback` when `GEMINI_API_KEY` is unset.
  - `backend/services/ingestion.py` & `backend/utils/file_security.py`: Unified `POST /api/v1/messages` supporting JSON & multipart uploads with magic-byte MIME validation, size limits, UUID filenames, and safe static media serving (`/api/v1/uploads/{filename}`).
- **Phase 3 — SIE Intelligence**:
  - `backend/services/sie_client.py`: Dedicated `sie-sdk` wrapper implementing `encode_texts`, `score_candidates`, `extract_entities`, and verified `guard_message` (verifies `/v1/models` capability before invoking guard).
  - `backend/services/catalogue_matcher.py`: Persisted SQLite embeddings (`embedding_json`), Stage 1 dense retrieval + Stage 2 SIE Score reranking + deterministic attribute validation (`brand`, `pack_size`, `unit`, vague-reference ambiguity detection), cleanly distinguishing `sie_encode_score` (`real_inference`) from `fallback_local_lexical` (`local_fallback`).
- **Phase 4 — Agent & Business Rules**:
  - Deterministic rule services: `backend/services/inventory.py`, `backend/services/pricing.py`, `backend/services/credit_checker.py`, `backend/services/order_validator.py`.
  - `backend/services/agent.py`: `AgentToolkit` exposing all 10 controlled backend tools + Gemini Interactions API tool loop + multi-turn `clarify_order` context preservation.
- **Phase 5 — Safety & Approval**:
  - `backend/services/guard.py`: Deterministic confirmation/financial/policy safeguards + verified SIE Guard integration + safe regeneration & `GuardLogs` persistence.
  - `OrderApprovalService` in `backend/services/agent.py`: Transactional human-in-the-loop approval with atomic conditional lock preventing duplicate approvals & race conditions, live recheck, stock deduction, ledger update, and rollback to `HELD` on failure.
- **Phase 6 — Multimodal Inputs & Demo Assets**:
  - `backend/services/multimodal.py`: Clean `AudioTranscriptionProvider` (`gemini-3.5-transcribe`), `ImageOCRProvider` (`gemini-4-hydrogen` Vision), and `PDFExtractionService` (PyMuPDF digital text + scanned PDF OCR delegation). Returns explicit `PROVIDER_UNAVAILABLE` when `GEMINI_API_KEY` is missing.
  - `demo/generate_demo_assets.py`: Generated `demo/handwritten/scenario3_bengali_handwritten.png`, `demo/voice/scenario4_hindi_voice.wav`, `demo/orders/scenario5_credit_violation_po.pdf`, `demo/orders/scenario1_bengali.json`, `demo/orders/scenario2_hindi_messy.json`, `demo/expected_results/scenarios.json`.
- **Phase 7 — Frontend Integration**:
  - Next.js App Router pages: `/dashboard`, `/inbox`, `/orders`, `/orders/[id]`, `/catalogue`, `/retailers`, `/approvals`, `/agent-activity`, `/simulator`.
  - Light & dark mode support, responsive navigation, real API wiring, inline approved quantity editing with mandatory human confirmation modals.
- **Phase 8 — Real-Time WebSockets & Testing**:
  - `backend/services/websocket_manager.py` & `backend/api/ws.py` (`WS /ws/orders`) + `frontend/hooks/useOrderWebSocket.ts` with auto-reconnect and REST polling fallback.

## Pending Modules
- None (all Phases 1–8 implemented).

## Tests Passed
- `python -m pytest backend/tests -v`: **16 passed, 2 skipped** (live API tests require credentials):
  - `test_language_detection_and_normalization`
  - `test_inventory_and_pricing_and_credit`
  - `test_file_validation_security`
  - `test_approval_duplicate_and_rollback`
  - `test_transaction_rollback_when_stock_changes_before_approval`
  - `test_products_retailers_dashboard_and_reject_endpoints`
  - `test_pydantic_extraction_bounded_retry_on_malformed_json`
  - `test_sie_two_stage_matching_and_embedding_reuse`
  - `test_local_fallback_distinguishable_when_sie_unconfigured`
  - `test_guard_blocks_unauthorized_confirmation_and_financial_mismatch`
  - `test_scenario_1_normal_bengali_order`
  - `test_scenario_2_messy_hindi_product_reference`
  - `test_scenario_3_handwritten_bengali_order_unavailable_and_pipeline`
  - `test_scenario_4_ambiguous_hindi_voice_note_and_clarification`
  - `test_scenario_5_credit_limit_violation_pdf`
  - `test_websocket_broadcasts_live_order_events`
- `npx tsc --noEmit` in `frontend/`: Passed with 0 errors.

## Tests Failed
- None.

## External Credentials Required (Currently Unset on Host)
- `GEMINI_API_KEY`: Required to run live `test_live_gemini_multimodal_ocr_and_asr` (`gemini-4-hydrogen` extraction/vision/tool orchestration + `gemini-3.5-transcribe` audio transcription).
- `SIE_API_KEY`: Required to run live `test_live_sie_encode_and_score` (`BAAI/bge-m3` encode, `BAAI/bge-reranker-v2-m3` score, `urchade/gliner_multi-v2.1` extract, and verified SIE Guard).

## Known Limitations
- Without `GEMINI_API_KEY`, audio transcription and handwritten image OCR explicitly report `PROVIDER_UNAVAILABLE` and preserve original uploads without fabricating transcriptions; text extraction uses `local_rule_fallback`.
- Without `SIE_API_KEY`, catalogue matching uses `fallback_local_lexical` and guard checks use `deterministic_local_policy_guard`, explicitly labeled in API responses and UI badges.
