# Munim — Technical Requirements Document (TRD)

## 1. Architecture Overview
Munim uses a lightweight, full-stack JavaScript architecture optimized for local reliability, instant startup, and real-time two-device sync:

```text
[Phone 1: Shopkeeper UI (React + Vite)] <── SSE (/api/events) ──> [Node.js + Express API]
          │ (Wispr Flow dictates into focused input)                        │
          ▼                                                                  ▼
   [Web Speech TTS]                                            [Core Deterministic Engine]
                                                                 ├─ Hinglish/JSON Parser
[Phone 2: Customer Promise UI (/promise/:token)] ── POST ──────> ├─ Math & Date Validator
                                                                 ├─ Mishear Memory & CSV
                                                                 └─ JSON File Store (data/db.json)
```

## 2. Tech Stack
- **Runtime:** Node.js `v24.18.0` (native `node:test` for unit & integration testing).
- **Backend:** Express 4 + CORS + Server-Sent Events (SSE) for real-time 2-phone updates.
- **Persistence:** Atomic JSON file store (`server/data/db.json`) with in-memory cache and 1-click demo reset.
- **Frontend:** React 18 + Vite (fast HMR, clean component architecture, responsive mobile + desktop layout).
- **TTS:** Browser `window.speechSynthesis` (Hindi/Hinglish/English voices with visual transcript fallback).
- **Optional LLM:** Environment-configurable OpenAI-compatible endpoint (`OPENAI_API_KEY`) for messy natural-language → JSON extraction, paired with a **zero-dependency deterministic Hinglish parser fallback** so all flows work 100% offline.

## 3. Core Data Models (`core/models.js`)
- **Item:** `{ id, name, aliases: string[], unit, price }`
- **Customer:** `{ id, name, language: 'hinglish'|'hindi'|'kannada'|'english', balance: number }`
- **Transaction:** `{ id, customerId, customerName, items: [{ name, qty, unit, amount }], total, cash, credit, rawTranscript, correctedFrom?, timestamp }`
- **Promise:** `{ id, token, customerId, customerName, amount, dueDate, rawTranscript, status: 'pending'|'fulfilled'|'missed', createdAt }`
- **MishearEntry:** `{ id, wrong, right, context, timestamp }`
- **Metrics:** `{ typedChars: number, voiceChars: number, plainCorrect: number, plainTotal: number, primedCorrect: number, primedTotal: number, taskTimingsMs: number[] }`

## 4. Deterministic Validation Rules (`core/validator.js`)
1. **Arithmetic Invariant:** `transaction.cash + transaction.credit === transaction.total`. If `baaki udhaar` is spoken, `credit = total - cash`. If explicit numbers conflict, return `VALIDATION_ERROR` with exact discrepancy.
2. **`"Kal"` Disambiguation:**
   - Past tense markers (`liya`, `diya`, `tha`, `yesterday`) → `today - 1 day`.
   - Future tense markers (`dunga`, `dega`, `bhej`, `promise`, `tomorrow`) → `today + 1 day`.
   - Weekday names (`Sunday`, `Monday`, `Somvar`, `Ravivar`, etc.) → next upcoming occurrence of that weekday.
3. **Self-Correction Extraction:**
   - Numeric correction: `X... nahi[,] Y` or `nahi Y` replaces `X` with `Y` before parsing.
   - Item correction: `X, not Y` or `Y nahi[,] X` logs `(Y -> X)` into Mishear Memory and uses `X`.

## 5. API Contract
- `GET /api/health` — Server health check.
- `GET /api/state` — Full dashboard state (customers, items, transactions, promises, mishears, metrics).
- `POST /api/dictate/parse` — Parses raw Flow transcript (`mode: 'sale'|'shelf'|'query'|'reminder'|'auto'`), runs validation, returns proposed structured action + TTS read-back text (does NOT save).
- `POST /api/dictate/confirm` — Commits a validated action to the ledger and broadcasts SSE update.
- `GET /api/dictionary.csv` — Downloads Wispr Flow Dictionary CSV (`word,replacement` / term list).
- `POST /api/promise/:token` — Customer submits spoken promise on Phone 2; validates, saves, and broadcasts SSE update to Phone 1.
- `POST /api/demo/reset` — Resets database to clean demo seed state.
- `GET /api/events` — SSE stream emitting `state_updated` events.
