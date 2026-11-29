# Munim — Engineering & Hackathon Rules

These rules govern every line of code, every UI decision, and every test we run for **Munim** (Scaler × Wispr Flow Hackathon — "India Runs on Voice").

## 1. Wispr Flow First (Ground Rules)
1. **Flow = Speech → Clean Text in Any Focused Field:** Never build a fake speech-to-text engine to replace Flow. Every input box must be clean, auto-focused, and ready for Wispr Flow dictation.
2. **Zero-Typing UX:** Track `typedCharacters` vs `dictatedCharacters` (and paste/burst input vs single-keystroke typing) so the UI proves `Typed characters: 0 | Voice share: 100%`.
3. **Separate TTS for Read-Back:** Flow does not talk back. Use browser `speechSynthesis` (with a visual fallback transcript) for all confirmations and read-backs.
4. **One Language per Dictation:** Support manual language selection (Hinglish, Hindi, Kannada, English) per shopkeeper and per customer. Never force mixed 3-language parsing in one utterance.
5. **Confirm Before Commit:** Pipeline is strictly: `Flow Text → Parser/LLM JSON → Deterministic Code Validation → TTS Read-Back → User "Haan" Confirm → Save`.
6. **Label Mocks Honestly:** WhatsApp Business API is not used; `wa.me` share links and simulated overdue timers are explicitly labeled `[MOCKED]` in the UI.

## 2. Deterministic Code Over AI Magic
7. **AI Never Does Arithmetic:** All totals, `cash + credit == total` checks, running balances, and date calculations are executed in deterministic TypeScript/JavaScript code, never trusted to an LLM.
8. **Offline/Stage-Safe Fallback:** If no LLM API key is configured or the network drops on stage, the deterministic Hinglish/English parser handles all core demo utterances seamlessly.
9. **No Silent Failures:** Every validation mismatch (e.g., `cash + credit != total` or unknown SKU) triggers a clear spoken & visual prompt for spoken correction.

## 3. Code Quality & Testing Discipline
10. **Phase-by-Phase Verification:** No phase is marked complete until its automated tests pass after the final edit of that phase.
11. **Clean Modularity:** Keep business logic (`core/`), API/sync (`server/`), and UI (`client/`) strictly separated with zero duplicated validation logic.
12. **Demo Reset Button:** Always provide a 1-click "Reset Demo State" button so stage rehearsals take 2 seconds to reset.
