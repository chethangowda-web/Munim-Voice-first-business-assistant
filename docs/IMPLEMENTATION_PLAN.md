# Munim — Phased Implementation & Testing Plan

## Phase 1: Core Ledger Engine, Deterministic Parser & Validators
- **Deliverables:**
  - `src/core/parser.js` — Hinglish/English/Kannada-friendly deterministic parser for sales, self-corrections (`"90... nahi, 95"`), SKU corrections (`"Monaco, not Parle-G"`), Shelf Walk items, voice queries, reminders, and customer promises (`"Sunday ko 300 de dunga"`).
  - `src/core/validator.js` — Arithmetic invariant checks (`cash + credit === total`), `"kal"` tense/date disambiguation, and read-back generator.
  - `src/core/store.js` — In-memory + JSON persistence store, Flow Dictionary CSV generator, and seed data.
- **Test Gate:** `node --test tests/core.test.js` — 100% pass on all parsing, self-correction, date disambiguation, math validation, and CSV export tests.

## Phase 2: Backend API, SSE Real-Time Sync & Integration Tests
- **Deliverables:**
  - `src/server/app.js` — Express server with all REST endpoints (`/api/state`, `/api/dictate/parse`, `/api/dictate/confirm`, `/api/dictionary.csv`, `/api/promise/:token`, `/api/demo/reset`, `/api/events`).
- **Test Gate:** `node --test tests/api.test.js` — Spins up server on ephemeral port, tests full parse → confirm flow, CSV download, 2nd-phone promise submission, and SSE broadcast.

## Phase 3: Shopkeeper Voice-First Dashboard (React + Vite)
- **Deliverables:**
  - `client/` React application with:
    - Auto-focused Wispr Flow Dictation Bar + keystroke vs voice tracker (`Typed: 0 | Voice: 100%`).
    - TTS Read-Back & `"Haan"` Confirm Card.
    - Shelf Walk Mode + 1-click Flow Dictionary CSV Export.
    - Mishear Memory & Plain vs Dictionary-Primed Accuracy chart.
    - Snippets (Soft / Firm / Final) & `[MOCKED]` WhatsApp Share (`wa.me`) + QR/Link for Phone 2.
    - Live Judge Scoreboard.
- **Test Gate:** `npm run build` in `client/` succeeds with 0 errors, and Express serves the built app cleanly.

## Phase 4: Customer 2nd-Phone Promise Page (`/promise/:token`)
- **Deliverables:**
  - Dedicated mobile-first `/promise/:token` route in React client.
  - One-tap giant mic/dictation box, TTS balance summary, `"Haan"` confirm, and real-time SSE sync back to Shopkeeper Dashboard.
- **Test Gate:** End-to-end verification of Shopkeeper → Reminder Link → Customer Promise → Live Dashboard Update.

## Phase 5: Full E2E Verification & Demo Readiness
- **Deliverables:**
  - Run full test suite (`tests/core.test.js` + `tests/api.test.js`), frontend build, and live server smoke test.
  - Verify demo reset and 90-second pitch script flows.
