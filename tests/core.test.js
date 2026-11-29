import test from 'node:test';
import assert from 'node:assert/strict';
import {
  applySelfCorrections,
  detectIntent,
  parseSaleTranscript,
  parseShelfWalkTranscript,
  parseQueryTranscript,
  parseReminderTranscript,
  parsePromiseTranscript,
  parseExpenseTranscript,
  parseStockTranscript,
} from '../src/core/parser.js';
import {
  resolveDateFromText,
  validateSaleDraft,
  validatePromiseDraft,
  validateExpenseDraft,
  validateStockDraft,
} from '../src/core/validator.js';
import { MunimStore } from '../src/core/store.js';

test('Self-correction handles numeric "90... nahi, 95" and SKU "Monaco, not Parle-G"', () => {
  const numRes = applySelfCorrections('Raju ko 2 kilo cheeni, 90... nahi, 95 rupaye, 50 cash, baaki udhaar');
  assert.match(numRes.cleanedText, /95 rupaye/);
  assert.equal(numRes.corrections[0].from, '90');
  assert.equal(numRes.corrections[0].to, '95');

  const skuRes = applySelfCorrections('Raju ko 1 packet Monaco, not Parle-G, 20 rupaye');
  assert.match(skuRes.cleanedText, /Monaco/);
  assert.doesNotMatch(skuRes.cleanedText, /Parle-G/);
  assert.equal(skuRes.mishears[0].wrong, 'Parle-G');
  assert.equal(skuRes.mishears[0].right, 'Monaco');
});

test('Parses messy Hinglish sale and validates cash + credit = total deterministically', () => {
  const store = new MunimStore();
  const draft = parseSaleTranscript(
    'Raju ko 2 kilo cheeni, 90 rupaye, 50 cash, baaki udhaar.',
    store.getState().catalogue
  );
  assert.equal(draft.customerName, 'Raju');
  assert.equal(draft.total, 90);
  assert.equal(draft.cash, 50);
  assert.equal(draft.remainderIsCredit, true);

  const check = validateSaleDraft(draft, store.getState().catalogue);
  assert.equal(check.valid, true);
  assert.equal(check.normalized.credit, 40);
  assert.equal(check.normalized.items[0].name, 'Cheeni');
  assert.equal(check.normalized.items[0].qty, 2);
});

test('Rejects arithmetic mismatch when cash + credit != total', () => {
  const check = validateSaleDraft(
    {
      customerName: 'Raju',
      items: [{ name: 'Cheeni', qty: 2, unit: 'kilo' }],
      total: 100,
      cash: 40,
      credit: 30,
      remainderIsCredit: false,
      rawTranscript: 'test',
    },
    []
  );
  assert.equal(check.valid, false);
  assert.match(check.errors[0], /Math mismatch/);
});

test('Disambiguates "kal" by tense (yesterday vs tomorrow) and resolves weekdays', () => {
  // Reference date: Wednesday 2026-11-25
  const ref = new Date(2026, 10, 25);

  const past = resolveDateFromText('kal 200 rupaye diya tha', ref);
  assert.equal(past.isoDate, '2026-11-24');
  assert.equal(past.disambiguated, true);

  const future = resolveDateFromText('kal 300 de dunga', ref);
  assert.equal(future.isoDate, '2026-11-26');
  assert.equal(future.disambiguated, true);

  const sunday = resolveDateFromText('Sunday ko 300 de dunga', ref);
  assert.equal(sunday.isoDate, '2026-11-29');
});

test('Shelf Walk parses multiple items and exports Flow Dictionary CSV', () => {
  const store = new MunimStore();
  const shelf = parseShelfWalkTranscript('Parle-G 10 rupaye, Monaco 20 rupaye, Dairy Milk 40 rupaye');
  assert.equal(shelf.items.length, 3);
  store.commitShelfItems(shelf.items);

  const csv = store.exportFlowDictionaryCSV();
  assert.match(csv, /"Dairy Milk","Dairy Milk","catalogue_sku"/);
  assert.match(csv, /"Parle-G","Monaco","mishear_memory"/);
});

test('Voice queries, reminders, and 2nd-phone customer promise loop work end-to-end in store', () => {
  const store = new MunimStore();

  // Intent detection
  assert.equal(detectIntent('kiska udhaar baaki hai?'), 'query');
  assert.equal(detectIntent('Raju ko reminder bhej do'), 'reminder');

  const query = parseQueryTranscript('kiska udhaar baaki hai?');
  const answer = store.answerVoiceQuery(query);
  assert.match(answer.answerText, /Raju/);

  const rem = parseReminderTranscript('Raju ko firm reminder bhej do');
  assert.equal(rem.customerName, 'Raju');
  assert.equal(rem.tier, 'firm');

  const linkObj = store.createReminderPromiseLink(rem.customerName, rem.tier, 'http://localhost:3000');
  assert.ok(linkObj.promise.token);
  assert.match(linkObj.whatsappUrl, /^https:\/\/wa\.me\/\?text=/);

  const parsedPromise = parsePromiseTranscript('Sunday ko 300 de dunga');
  const validatedPromise = validatePromiseDraft(parsedPromise);
  assert.equal(validatedPromise.valid, true);

  const saved = store.submitCustomerPromise(linkObj.promise.token, validatedPromise.normalized);
  assert.equal(saved.promise.status, 'promised');
  assert.equal(saved.promise.amount, 300);
});

test('Supports Cash + UPI + Udhaar sales, Kannada stock add, expenses, and Daily Summary', () => {
  const store = new MunimStore();

  // 1. Sale with Cash + UPI + Udhaar
  const sale = parseSaleTranscript(
    'Raju ko 2 kilo cheeni, 95 rupaye, 30 cash, 25 upi, baaki udhaar.',
    store.getState().catalogue
  );
  const saleCheck = validateSaleDraft(sale, store.getState().catalogue);
  assert.equal(saleCheck.valid, true);
  assert.equal(saleCheck.normalized.upi, 25);
  assert.equal(saleCheck.normalized.credit, 40);
  store.commitSale(saleCheck.normalized);

  // Cheeni stock started at 18 -> 16 after selling 2 kilo
  const cheeni = store.getState().catalogue.find((c) => c.name === 'Cheeni');
  assert.equal(cheeni.stock, 16);

  // 2. Kannada stock add
  assert.equal(detectIntent('10 kilo rice stock add maadu'), 'stock');
  const stockParsed = parseStockTranscript('10 kilo rice stock add maadu', store.getState().catalogue);
  const stockCheck = validateStockDraft(stockParsed);
  assert.equal(stockCheck.valid, true);
  const updatedRice = store.commitStockAdd(stockCheck.normalized);
  assert.equal(updatedRice.name, 'Rice');
  assert.equal(updatedRice.stock, 13); // 3 + 10

  // 3. Expense & Daily Summary
  assert.equal(detectIntent('200 rupaye bijli bill expense cash'), 'expense');
  const expParsed = parseExpenseTranscript('200 rupaye bijli bill expense cash');
  const expCheck = validateExpenseDraft(expParsed);
  assert.equal(expCheck.valid, true);
  store.commitExpense(expCheck.normalized);

  const summary = store.getDailySummary();
  assert.ok(summary.revenue >= 95);
  assert.ok(summary.upiIn >= 25);
  assert.ok(summary.expenses >= 200);
});
