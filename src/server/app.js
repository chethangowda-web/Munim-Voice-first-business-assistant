import express from 'express';
import cors from 'cors';
import fs from 'node:fs';
import path from 'node:path';
import {
  applySelfCorrections,
  detectIntent,
  parseSaleTranscript,
  parseShelfWalkTranscript,
  parseQueryTranscript,
  parseReminderTranscript,
  parsePromiseTranscript,
  parsePaymentTranscript,
  parseExpenseTranscript,
  parseStockTranscript,
} from '../core/parser.js';
import {
  validateSaleDraft,
  validatePromiseDraft,
  validateExpenseDraft,
  validateStockDraft,
} from '../core/validator.js';
import { MunimStore } from '../core/store.js';
import {
  SARVAM_LANGUAGES,
  hasSarvamApiKey,
  sarvamTextToSpeech,
  sarvamSpeechToText,
} from './sarvam.js';

export function createApp({ dataFilePath = null, clientDistDir = null } = {}) {
  const app = express();
  const store = new MunimStore(dataFilePath);
  const sseClients = new Set();

  app.use(cors());
  app.use(express.json({ limit: '15mb' }));

  function broadcast(event, payload) {
    const data = `event: ${event}\ndata: ${JSON.stringify(payload)}\n\n`;
    for (const res of sseClients) {
      res.write(data);
    }
  }

  app.get('/api/health', (req, res) => {
    res.json({ ok: true, service: 'munim-api', sarvamConfigured: hasSarvamApiKey() });
  });

  app.get('/api/sarvam/status', (req, res) => {
    res.json({
      configured: hasSarvamApiKey(),
      languages: SARVAM_LANGUAGES,
    });
  });

  app.post('/api/sarvam/tts', async (req, res) => {
    try {
      const { text, language } = req.body || {};
      const result = await sarvamTextToSpeech({
        text,
        language: language || store.getState().language,
      });
      res.json(result);
    } catch (err) {
      res.status(502).json({ fallback: true, error: err.message });
    }
  });

  app.post('/api/sarvam/stt', async (req, res) => {
    try {
      const { audioBase64, mimeType, language } = req.body || {};
      if (!audioBase64) {
        return res.status(400).json({ error: 'audioBase64 is required' });
      }
      const result = await sarvamSpeechToText({
        audioBase64,
        mimeType,
        language: language || store.getState().language,
      });
      res.json(result);
    } catch (err) {
      res.status(502).json({ fallback: true, error: err.message });
    }
  });

  app.get('/api/state', (req, res) => {
    res.json(store.getState());
  });

  app.get('/api/events', (req, res) => {
    res.writeHead(200, {
      'Content-Type': 'text/event-stream',
      'Cache-Control': 'no-cache',
      Connection: 'keep-alive',
    });
    res.write(`event: connected\ndata: ${JSON.stringify({ ok: true })}\n\n`);
    sseClients.add(res);
    req.on('close', () => {
      sseClients.delete(res);
    });
  });

  app.post('/api/metrics/input', (req, res) => {
    const { typedChars = 0, voiceChars = 0 } = req.body || {};
    store.recordInputMetrics({ typedChars, voiceChars });
    broadcast('state_updated', store.getState());
    res.json({ metrics: store.getState().metrics });
  });

  app.post('/api/language', (req, res) => {
    const { language } = req.body || {};
    if (language) {
      store.getState().language = language;
      store.save();
      broadcast('state_updated', store.getState());
    }
    res.json({ language: store.getState().language });
  });

  app.post('/api/dictate/parse', (req, res) => {
    const { transcript, mode = 'auto', typedChars = 0, voiceChars = 0 } = req.body || {};
    if (!transcript || !String(transcript).trim()) {
      return res.status(400).json({ error: 'Transcript cannot be empty.' });
    }

    // Track input metrics
    store.recordInputMetrics({
      typedChars,
      voiceChars: voiceChars || String(transcript).length,
    });

    const intent = detectIntent(transcript, mode);

    if (intent === 'shelf') {
      const parsed = parseShelfWalkTranscript(transcript);
      for (const mh of parsed.mishears) {
        store.logMishear(mh.wrong, mh.right, 'Shelf Walk correction');
      }
      if (parsed.items.length === 0) {
        return res.json({
          intent: 'shelf',
          valid: false,
          errors: ['No items detected. Example: "Parle-G 10 rupaye, Monaco 20 rupaye"'],
          readBackText: 'Koi item samajh nahi aaya. Dobara bolein, jaise Parle-G 10 rupaye.',
        });
      }
      return res.json({
        intent: 'shelf',
        valid: true,
        parsed,
        readBackText: `${parsed.items.length} items mile: ${parsed.items.map((i) => `${i.name} ₹${i.price}`).join(', ')}. Catalogue mein save karun?`,
      });
    }

    if (intent === 'query') {
      const parsed = parseQueryTranscript(transcript);
      const answer = store.answerVoiceQuery(parsed);
      return res.json({
        intent: 'query',
        valid: true,
        parsed,
        answer,
        readBackText: answer.answerText,
      });
    }

    if (intent === 'stock') {
      const parsed = parseStockTranscript(transcript, store.getState().catalogue);
      const validation = validateStockDraft(parsed);
      return res.json({
        intent: 'stock',
        ...validation,
      });
    }

    if (intent === 'expense') {
      const parsed = parseExpenseTranscript(transcript);
      const validation = validateExpenseDraft(parsed);
      return res.json({
        intent: 'expense',
        ...validation,
      });
    }

    if (intent === 'stock') {
      const item = store.commitStockAdd(payload);
      broadcast('state_updated', store.getState());
      return res.json({
        ok: true,
        item,
        readBackText: `${item.name} stock updated: ab ${item.stock} ${item.unit} available hai.`,
      });
    }

    if (intent === 'expense') {
      const exp = store.commitExpense(payload);
      broadcast('state_updated', store.getState());
      return res.json({
        ok: true,
        expense: exp,
        readBackText: `Expense save ho gaya: ${exp.title} ₹${exp.amount}.`,
      });
    }

    if (intent === 'payment') {
      const parsed = parsePaymentTranscript(transcript);
      if (!parsed.customerName || !parsed.amount) {
        return res.json({
          intent: 'payment',
          valid: false,
          errors: ['Customer name or payment amount missing. Example: "Raju ne 200 cash diya"'],
          readBackText: 'Naam ya rakam samajh nahi aayi. Bolein: Raju ne 200 diya.',
        });
      }
      return res.json({
        intent: 'payment',
        valid: true,
        parsed,
        readBackText: `${parsed.customerName} ne ₹${parsed.amount} jama kiye. Udhaar se kam karun?`,
      });
    }

    if (intent === 'reminder') {
      const parsed = parseReminderTranscript(transcript);
      const origin = req.headers.origin || `${req.protocol}://${req.get('host')}`;
      const reminder = store.createReminderPromiseLink(parsed.customerName, parsed.tier, origin);
      if (reminder.error) {
        return res.json({
          intent: 'reminder',
          valid: false,
          errors: [reminder.error],
          readBackText: reminder.error,
        });
      }
      broadcast('state_updated', store.getState());
      return res.json({
        intent: 'reminder',
        valid: true,
        parsed,
        reminder,
        readBackText: `${reminder.customer.name} ka ₹${reminder.customer.balance} udhaar reminder tayyar hai. WhatsApp par bhej dein.`,
      });
    }

    if (intent === 'correction') {
      const { mishears } = applySelfCorrections(transcript);
      if (mishears.length === 0) {
        return res.json({
          intent: 'correction',
          valid: false,
          errors: ['Say correction like "Monaco, not Parle-G".'],
          readBackText: 'Correction samajh nahi aaya. Bolein: Monaco, not Parle-G.',
        });
      }
      const logged = mishears.map((m) => store.logMishear(m.wrong, m.right, 'Spoken Mishear Memory'));
      broadcast('state_updated', store.getState());
      return res.json({
        intent: 'correction',
        valid: true,
        logged,
        readBackText: `Dictionary update ho gaya: ${mishears.map((m) => `${m.wrong} ki jagah ${m.right}`).join(', ')}.`,
      });
    }

    // Default: sale / udhaar
    const parsed = parseSaleTranscript(transcript, store.getState().catalogue);
    for (const mh of parsed.mishears) {
      store.logMishear(mh.wrong, mh.right, 'Sale spoken correction');
    }
    const validation = validateSaleDraft(parsed, store.getState().catalogue);
    return res.json({
      intent: 'sale',
      ...validation,
    });
  });

  app.post('/api/dictate/confirm', (req, res) => {
    const { intent, payload } = req.body || {};
    if (!intent || !payload) {
      return res.status(400).json({ error: 'intent and payload are required.' });
    }

    if (intent === 'sale') {
      const result = store.commitSale(payload);
      broadcast('state_updated', store.getState());
      return res.json({
        ok: true,
        result,
        readBackText: `Save ho gaya. ${result.customer.name} ka kul udhaar ab ₹${result.customer.balance} hai.`,
      });
    }

    if (intent === 'shelf') {
      const added = store.commitShelfItems(payload.items || []);
      broadcast('state_updated', store.getState());
      return res.json({
        ok: true,
        added,
        readBackText: `${added.length} items catalogue aur Flow Dictionary mein save ho gaye.`,
      });
    }

    if (intent === 'stock') {
      const parsed = parseStockTranscript(transcript, store.getState().catalogue);
      const validation = validateStockDraft(parsed);
      return res.json({
        intent: 'stock',
        ...validation,
      });
    }

    if (intent === 'expense') {
      const parsed = parseExpenseTranscript(transcript);
      const validation = validateExpenseDraft(parsed);
      return res.json({
        intent: 'expense',
        ...validation,
      });
    }

    if (intent === 'stock') {
      const item = store.commitStockAdd(payload);
      broadcast('state_updated', store.getState());
      return res.json({
        ok: true,
        item,
        readBackText: `${item.name} stock updated: ab ${item.stock} ${item.unit} available hai.`,
      });
    }

    if (intent === 'expense') {
      const exp = store.commitExpense(payload);
      broadcast('state_updated', store.getState());
      return res.json({
        ok: true,
        expense: exp,
        readBackText: `Expense save ho gaya: ${exp.title} ₹${exp.amount}.`,
      });
    }

    if (intent === 'payment') {
      const result = store.commitPayment(payload);
      if (result.error) {
        return res.status(400).json({ error: result.error });
      }
      broadcast('state_updated', store.getState());
      return res.json({
        ok: true,
        result,
        readBackText: `Payment save ho gayi. ${result.customer.name} ka baaki udhaar ab ₹${result.customer.balance} hai.`,
      });
    }

    return res.status(400).json({ error: `Unsupported confirm intent: ${intent}` });
  });

  app.get('/api/dictionary.csv', (req, res) => {
    const csv = store.exportFlowDictionaryCSV();
    res.setHeader('Content-Type', 'text/csv; charset=utf-8');
    res.setHeader('Content-Disposition', 'attachment; filename="munim_flow_dictionary.csv"');
    res.send(csv);
  });

  app.get('/api/promise/:token', (req, res) => {
    const info = store.getPromiseByToken(req.params.token);
    if (!info) {
      return res.status(404).json({ error: 'Promise link not found.' });
    }
    return res.json(info);
  });

  app.post('/api/promise/:token', (req, res) => {
    const { transcript, confirm = true } = req.body || {};
    if (!transcript || !String(transcript).trim()) {
      return res.status(400).json({ error: 'Please speak your repayment promise.' });
    }
    const parsed = parsePromiseTranscript(transcript);
    const validation = validatePromiseDraft(parsed);
    if (!validation.valid) {
      return res.status(400).json(validation);
    }

    if (!confirm) {
      return res.json({ ...validation, saved: false });
    }

    const result = store.submitCustomerPromise(req.params.token, validation.normalized);
    if (result.error) {
      return res.status(404).json({ error: result.error });
    }

    broadcast('promise_received', {
      promise: result.promise,
      state: store.getState(),
    });
    broadcast('state_updated', store.getState());

    return res.json({
      ok: true,
      saved: true,
      promise: result.promise,
      readBackText: `Dhanyavaad! Aapka ${result.promise.dateLabel} ko ₹${result.promise.amount} dene ka wada save ho gaya.`,
    });
  });

  app.post('/api/promises/:id/overdue', (req, res) => {
    const updated = store.simulateOverduePromise(req.params.id);
    if (!updated) return res.status(404).json({ error: 'Promise not found' });
    broadcast('state_updated', store.getState());
    res.json({ ok: true, promise: updated });
  });

  app.post('/api/demo/reset', (req, res) => {
    const state = store.reset();
    broadcast('state_updated', state);
    res.json({ ok: true, state });
  });

  // Serve built React frontend if available
  if (clientDistDir && fs.existsSync(clientDistDir)) {
    app.use(express.static(clientDistDir));
    app.get('*', (req, res, next) => {
      if (req.path.startsWith('/api/')) return next();
      res.sendFile(path.join(clientDistDir, 'index.html'));
    });
  }

  return { app, store };
}
