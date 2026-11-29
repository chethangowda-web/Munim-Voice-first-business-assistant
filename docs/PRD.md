# Munim — Product Requirements Document (PRD)

## 1. Product Vision
**Munim** is a two-way, voice-first kirana credit (*udhaar*) and shop ledger built for **Wispr Flow**. Unlike Khatabook-style apps that only let shopkeepers type entries and send one-way reminders, Munim runs on voice at **both ends**: the shopkeeper dictates sales, stock, and reminders, and the customer speaks their repayment promise on a second phone to close the credit loop.

## 2. Target Users
- **Primary User (Shopkeeper):** Kirana / small retail store owner in India who speaks Hinglish, Hindi, or regional languages (e.g., Kannada) and prefers hands-free voice over typing.
- **Secondary User (Customer):** Regular neighbourhood buyer (e.g., "Raju") who receives a WhatsApp share link and records a 1-sentence spoken repayment promise.
- **Demo Evaluator (Hackathon Judge):** Evaluates Wispr Flow integration depth, zero-typing UX, closed-loop innovation, and live demo reliability.

## 3. Core Features & Requirements

### F1. Voice Sale & Udhaar Entry (with Live Self-Correction)
- Shopkeeper dictates: `"Raju ko 2 kilo cheeni, 90 rupaye, 50 cash, baaki udhaar."`
- Supports live self-corrections: `"90... nahi, 95"` and SKU corrections: `"Monaco, not Parle-G"`.
- Code validates: `cash + credit == total`, item exists in catalogue (or prompts quick add).
- TTS reads back summary; `"Haan"` (or tap Confirm) saves to ledger.

### F2. Shelf Walk (Voice Catalogue Setup + Flow Dictionary CSV)
- Shopkeeper walks the shop dictating items and prices: `"Parle-G 10 rupaye, Monaco 20 rupaye, Cheeni 45 rupaye kilo"`.
- Builds the shop catalogue and exports a **Wispr Flow Dictionary CSV** containing Indian brand names, local terms, and customer names.

### F3. Mishear Memory & Accuracy Proof
- Every spoken correction (`"Monaco, not Parle-G"`) is logged in Mishear Memory and appended to the Flow Dictionary CSV.
- Displays **Plain vs. Dictionary-Primed Accuracy** comparison on screen.

### F4. Voice Queries
- `"Kiska udhaar baaki hai?"` → lists customers with pending balances and reads top debtors aloud.
- `"Aaj ki bikri kitni?"` → reads today's total sales, cash collected, and new *udhaar*.

### F5. Snippets & Reminder Tiers (Soft / Firm / Final)
- `"Raju ko reminder bhej do"` drafts a polite reminder from **Soft / Firm / Final** Snippets based on promise status.
- Generates a **WhatsApp Share (`wa.me`)** link containing a unique **Customer Promise Link** (`/promise/:token`).

### F6. Two-Phone Customer Promise Loop
- Customer opens `/promise/:token` on Phone 2, sees their balance, taps one big mic button/input, and dictates: `"Sunday ko 300 de dunga"`.
- Code parses the relative date (`"Sunday"`, `"kal"` disambiguated by future tense), validates, confirms, and **updates Phone 1 Shopkeeper Dashboard in real time**.

### F7. Judge Scoreboard (Always Visible)
- `Typed Characters: 0` | `Voice Share: 100%`
- `Seconds per Task: Voice vs Typing`
- `Plain vs Dictionary-Primed Accuracy`
- Spoken Build Log modal/drawer.

## 4. Non-Goals / Out of Scope
- No real UPI/payment processing or spoken PINs/OTPs.
- No live WhatsApp Business API (use `wa.me` share links, labeled `[MOCKED]`).
- No multi-tenant cloud auth (local single-shop demo with instant reset).
