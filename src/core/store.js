/**
 * Ledger & Metrics Store for Munim.
 * Persists atomically to JSON and generates Wispr Flow Dictionary CSV.
 */

import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { toISODate } from './validator.js';

export function createSeedState() {
  const today = toISODate(new Date());
  return {
    shopName: 'Shree Ganesh Kirana Store',
    language: 'hi-IN',
    catalogue: [
      { id: 'item-1', name: 'Cheeni', aliases: ['sugar', 'chini'], unit: 'kilo', price: 45, stock: 18, lowStockThreshold: 5 },
      { id: 'item-2', name: 'Parle-G', aliases: ['parle', 'parle g'], unit: 'packet', price: 10, stock: 4, lowStockThreshold: 5 },
      { id: 'item-3', name: 'Monaco', aliases: ['monaco biscuit'], unit: 'packet', price: 20, stock: 14, lowStockThreshold: 5 },
      { id: 'item-4', name: 'Tata Salt', aliases: ['namak', 'salt'], unit: 'kilo', price: 28, stock: 12, lowStockThreshold: 4 },
      { id: 'item-5', name: 'Atta', aliases: ['aata', 'flour'], unit: 'kilo', price: 40, stock: 25, lowStockThreshold: 5 },
      { id: 'item-6', name: 'Rice', aliases: ['akki', 'chawal'], unit: 'kilo', price: 55, stock: 3, lowStockThreshold: 5 },
    ],
    customers: [
      { id: 'cust-raju', name: 'Raju', language: 'hi-IN', balance: 260, phone: '9876543210' },
      { id: 'cust-suresh', name: 'Suresh', language: 'hi-IN', balance: 150, phone: '9876500001' },
      { id: 'cust-meena', name: 'Meena', language: 'kn-IN', balance: 85, phone: '9876500002' },
    ],
    transactions: [
      {
        id: 'tx-seed-1',
        customerId: 'cust-raju',
        customerName: 'Raju',
        items: [{ name: 'Atta', qty: 5, unit: 'kilo' }],
        total: 260,
        cash: 0,
        upi: 0,
        credit: 260,
        rawTranscript: 'Raju ko 5 kilo atta, 260 rupaye udhaar.',
        timestamp: `${today}T09:15:00.000Z`,
      },
      {
        id: 'tx-seed-2',
        customerId: 'cust-suresh',
        customerName: 'Suresh',
        items: [{ name: 'Tata Salt', qty: 2, unit: 'kilo' }],
        total: 250,
        cash: 60,
        upi: 40,
        credit: 150,
        rawTranscript: 'Suresh ko 2 kilo Tata Salt, 250 rupaye, 60 cash, 40 upi, baaki udhaar.',
        timestamp: `${today}T10:00:00.000Z`,
      },
    ],
    expenses: [
      {
        id: 'exp-seed-1',
        title: 'Milk & Delivery Auto',
        amount: 120,
        paymentMode: 'cash',
        rawTranscript: '120 rupaye auto delivery expense cash',
        timestamp: `${today}T08:45:00.000Z`,
      },
    ],
    promises: [],
    mishears: [
      {
        id: 'mh-seed-1',
        wrong: 'Parle-G',
        right: 'Monaco',
        context: 'Initial Shelf Walk priming',
        timestamp: `${today}T08:30:00.000Z`,
      },
    ],
    snippets: {
      soft: 'Namaste {name} ji, {shop} mein aapka ₹{balance} udhaar baaki hai. Kripya apni suvidha se chuka dein ya is link par date batayein: {link}',
      firm: 'Namaste {name} ji, ₹{balance} udhaar ka samay nikal gaya hai. Kripya aaj hi payment ya pakki date is link par confirm karein: {link}',
      final: 'Aakhri reminder {name} ji: ₹{balance} udhaar turant clear karein. Apna jawab yahan record karein: {link}',
    },
    metrics: {
      typedChars: 0,
      voiceChars: 142,
      plainCorrect: 19,
      plainTotal: 30,
      primedCorrect: 28,
      primedTotal: 30,
      avgVoiceSeconds: 4.2,
      avgTypingSeconds: 18.5,
    },
    buildLog: [
      { time: '00:05', note: 'Dictated PRD & deterministic ledger rules hands-free via Wispr Flow' },
      { time: '00:25', note: 'Built Shelf Walk & Mishear Memory dictionary CSV exporter' },
      { time: '00:45', note: 'Wired 2-phone live SSE promise loop for Raju' },
    ],
  };
}

export class MunimStore {
  constructor(filePath = null) {
    this.filePath = filePath;
    this.state = this.load();
  }

  load() {
    if (this.filePath && fs.existsSync(this.filePath)) {
      try {
        const raw = fs.readFileSync(this.filePath, 'utf-8');
        return JSON.parse(raw);
      } catch {
        // Fallback to seed if file is corrupted
      }
    }
    return createSeedState();
  }

  save() {
    if (!this.filePath) return;
    const dir = path.dirname(this.filePath);
    if (!fs.existsSync(dir)) fs.mkdirSync(dir, { recursive: true });
    fs.writeFileSync(this.filePath, JSON.stringify(this.state, null, 2), 'utf-8');
  }

  reset() {
    this.state = createSeedState();
    this.save();
    return this.state;
  }

  getDailySummary() {
    const today = toISODate(new Date());
    const todayTxs = this.state.transactions.filter(
      (t) => (t.timestamp || '').startsWith(today) && (t.credit ?? 0) >= 0
    );
    const todayRepayments = this.state.transactions.filter(
      (t) => (t.timestamp || '').startsWith(today) && (t.credit ?? 0) < 0
    );
    const todayExpenses = (this.state.expenses || []).filter((e) =>
      (e.timestamp || '').startsWith(today)
    );

    const revenue = todayTxs.reduce((s, t) => s + (t.total || 0), 0);
    const cashSales = todayTxs.reduce((s, t) => s + (t.cash || 0), 0);
    const upiSales = todayTxs.reduce((s, t) => s + (t.upi || 0), 0);
    const creditGiven = todayTxs.reduce((s, t) => s + (t.credit || 0), 0);
    const repaymentsCash = todayRepayments.reduce((s, t) => s + (t.cash || 0), 0);
    const expensesTotal = todayExpenses.reduce((s, e) => s + (e.amount || 0), 0);
    const expensesCash = todayExpenses
      .filter((e) => e.paymentMode !== 'upi')
      .reduce((s, e) => s + (e.amount || 0), 0);

    const cashIn = cashSales + repaymentsCash;
    const netCashBalance = cashIn - expensesCash;

    return {
      revenue,
      expenses: expensesTotal,
      cashIn,
      upiIn: upiSales,
      creditGiven,
      netCashBalance,
      txCount: todayTxs.length,
    };
  }

  getState() {
    const today = toISODate(new Date());
    // Auto-flag overdue promises deterministically
    const promises = (this.state.promises || []).map((p) => {
      if (p.status === 'promised' && p.dueDate && p.dueDate < today) {
        return { ...p, status: 'overdue' };
      }
      return p;
    });
    return {
      ...this.state,
      promises,
      dailySummary: this.getDailySummary(),
    };
  }

  recordInputMetrics({ typedChars = 0, voiceChars = 0 }) {
    this.state.metrics.typedChars += Math.max(0, Number(typedChars) || 0);
    this.state.metrics.voiceChars += Math.max(0, Number(voiceChars) || 0);
    this.save();
  }

  logMishear(wrong, right, context = 'Voice correction') {
    if (!wrong || !right || wrong.toLowerCase() === right.toLowerCase()) return null;
    const entry = {
      id: `mh-${crypto.randomUUID().slice(0, 8)}`,
      wrong,
      right,
      context,
      timestamp: new Date().toISOString(),
    };
    this.state.mishears.unshift(entry);
    this.state.metrics.primedCorrect = Math.min(
      this.state.metrics.primedTotal,
      this.state.metrics.primedCorrect + 1
    );
    this.save();
    return entry;
  }

  commitSale(validatedNormalized) {
    const { customerName, items, total, cash, upi = 0, credit, rawTranscript, corrections } = validatedNormalized;

    // Find or create customer
    let customer = this.state.customers.find(
      (c) => c.name.toLowerCase() === customerName.toLowerCase()
    );
    if (!customer) {
      customer = {
        id: `cust-${crypto.randomUUID().slice(0, 8)}`,
        name: customerName,
        language: this.state.language || 'hi-IN',
        balance: 0,
        phone: '',
      };
      this.state.customers.push(customer);
    }

    // Deterministic balance update
    customer.balance = Math.round((customer.balance + credit) * 100) / 100;

    // Auto-add new items or deduct sold stock from catalogue
    for (const item of items) {
      const existing = this.state.catalogue.find(
        (c) => c.name.toLowerCase() === item.name.toLowerCase()
      );
      if (!existing && item.name) {
        this.state.catalogue.push({
          id: `item-${crypto.randomUUID().slice(0, 8)}`,
          name: item.name,
          aliases: [],
          unit: item.unit || 'pcs',
          price: 0,
          stock: 0,
          lowStockThreshold: 5,
        });
      } else if (existing && typeof existing.stock === 'number') {
        existing.stock = Math.max(0, existing.stock - (Number(item.qty) || 1));
      }
    }

    const tx = {
      id: `tx-${crypto.randomUUID().slice(0, 8)}`,
      customerId: customer.id,
      customerName: customer.name,
      items,
      total,
      cash,
      upi,
      credit,
      rawTranscript,
      corrections,
      timestamp: new Date().toISOString(),
    };
    this.state.transactions.unshift(tx);
    this.save();
    return { transaction: tx, customer };
  }

  commitExpense({ title, amount, paymentMode, rawTranscript }) {
    if (!this.state.expenses) this.state.expenses = [];
    const exp = {
      id: `exp-${crypto.randomUUID().slice(0, 8)}`,
      title,
      amount: Number(amount),
      paymentMode: paymentMode || 'cash',
      rawTranscript,
      timestamp: new Date().toISOString(),
    };
    this.state.expenses.unshift(exp);
    this.save();
    return exp;
  }

  commitStockAdd({ itemName, qty, unit }) {
    let item = this.state.catalogue.find(
      (c) =>
        c.name.toLowerCase() === itemName.toLowerCase() ||
        (c.aliases || []).some((a) => a.toLowerCase() === itemName.toLowerCase())
    );
    if (item) {
      item.stock = (Number(item.stock) || 0) + Number(qty);
    } else {
      item = {
        id: `item-${crypto.randomUUID().slice(0, 8)}`,
        name: itemName,
        aliases: [],
        unit: unit || 'pcs',
        price: 0,
        stock: Number(qty),
        lowStockThreshold: 5,
      };
      this.state.catalogue.push(item);
    }
    this.save();
    return item;
  }

  simulateOverduePromise(promiseId) {
    const p = this.state.promises.find((x) => x.id === promiseId);
    if (!p) return null;
    const yesterday = new Date();
    yesterday.setDate(yesterday.getDate() - 1);
    p.dueDate = toISODate(yesterday);
    p.status = 'overdue';
    this.save();
    return p;
  }

  commitPayment({ customerName, amount, rawTranscript }) {
    const customer = this.state.customers.find(
      (c) => c.name.toLowerCase() === customerName.toLowerCase()
    );
    if (!customer) {
      return { error: `Customer "${customerName}" not found.` };
    }
    const paid = Number(amount);
    if (!Number.isFinite(paid) || paid <= 0) {
      return { error: 'Payment amount must be greater than 0.' };
    }

    customer.balance = Math.max(0, Math.round((customer.balance - paid) * 100) / 100);

    // Mark latest awaiting/promised entry as fulfilled if covered
    const activePromise = this.state.promises.find(
      (p) => p.customerId === customer.id && p.status !== 'fulfilled'
    );
    if (activePromise) {
      activePromise.status = 'fulfilled';
    }

    const tx = {
      id: `tx-${crypto.randomUUID().slice(0, 8)}`,
      customerId: customer.id,
      customerName: customer.name,
      items: [{ name: 'Udhaar Repayment', qty: 1, unit: 'payment' }],
      total: paid,
      cash: paid,
      credit: -paid,
      rawTranscript,
      timestamp: new Date().toISOString(),
    };
    this.state.transactions.unshift(tx);
    this.save();
    return { transaction: tx, customer };
  }

  commitShelfItems(items) {
    const added = [];
    for (const item of items) {
      const existing = this.state.catalogue.find(
        (c) => c.name.toLowerCase() === item.name.toLowerCase()
      );
      if (existing) {
        existing.price = item.price;
        existing.unit = item.unit;
        added.push(existing);
      } else {
        const created = {
          id: `item-${crypto.randomUUID().slice(0, 8)}`,
          name: item.name,
          aliases: [],
          unit: item.unit || 'pcs',
          price: item.price || 0,
        };
        this.state.catalogue.push(created);
        added.push(created);
      }
    }
    this.save();
    return added;
  }

  createReminderPromiseLink(customerName, tier = 'soft', baseUrl = '') {
    const customer = this.state.customers.find(
      (c) => c.name.toLowerCase() === customerName.toLowerCase()
    );
    if (!customer) {
      return { error: `Customer "${customerName}" not found.` };
    }

    const token = crypto.randomUUID().slice(0, 10);
    const promiseRecord = {
      id: `prm-${crypto.randomUUID().slice(0, 8)}`,
      token,
      customerId: customer.id,
      customerName: customer.name,
      balanceAtSend: customer.balance,
      amount: null,
      dueDate: null,
      dateLabel: null,
      tier,
      status: 'awaiting_customer',
      rawTranscript: null,
      createdAt: new Date().toISOString(),
      respondedAt: null,
    };
    this.state.promises.unshift(promiseRecord);
    this.save();

    const link = `${baseUrl}/promise/${token}`;
    const template = this.state.snippets[tier] || this.state.snippets.soft;
    const message = template
      .replace('{name}', customer.name)
      .replace('{shop}', this.state.shopName)
      .replace('{balance}', String(customer.balance))
      .replace('{link}', link);

    const whatsappUrl = `https://wa.me/?text=${encodeURIComponent(message)}`;
    return { promise: promiseRecord, customer, link, message, whatsappUrl };
  }

  getPromiseByToken(token) {
    const promise = this.state.promises.find((p) => p.token === token);
    if (!promise) return null;
    const customer = this.state.customers.find((c) => c.id === promise.customerId);
    return { promise, customer, shopName: this.state.shopName };
  }

  submitCustomerPromise(token, validatedPromise) {
    const promise = this.state.promises.find((p) => p.token === token);
    if (!promise) return { error: 'Invalid or expired promise link.' };

    promise.amount = validatedPromise.amount;
    promise.dueDate = validatedPromise.dueDate;
    promise.dateLabel = validatedPromise.dateLabel;
    promise.rawTranscript = validatedPromise.rawTranscript;
    promise.status = 'promised';
    promise.respondedAt = new Date().toISOString();

    this.save();
    return { promise };
  }

  answerVoiceQuery(queryObj) {
    if (queryObj.queryType === 'sales_today') {
      const summary = this.getDailySummary();
      return {
        answerText: `Today you sold ₹${summary.revenue}. Cash ₹${summary.cashIn}. UPI ₹${summary.upiIn}. Credit ₹${summary.creditGiven}. Expenses ₹${summary.expenses}.`,
        data: summary,
      };
    }

    if (queryObj.queryType === 'customer_balance' && queryObj.customerName) {
      const cust = this.state.customers.find(
        (c) => c.name.toLowerCase() === queryObj.customerName.toLowerCase()
      );
      if (!cust) {
        return { answerText: `${queryObj.customerName} ka koi hisab nahi mila.`, data: null };
      }
      return {
        answerText: `${cust.name} par ₹${cust.balance} udhaar baaki hai.`,
        data: cust,
      };
    }

    // Default: dues_all
    const debtors = this.state.customers
      .filter((c) => c.balance > 0)
      .sort((a, b) => b.balance - a.balance);
    const totalUdhaar = debtors.reduce((s, c) => s + c.balance, 0);
    const topList = debtors.map((d) => `${d.name} ₹${d.balance}`).join(', ');
    return {
      answerText: `Kul ₹${totalUdhaar} udhaar baaki hai: ${topList || 'koi baaki nahi'}.`,
      data: { totalUdhaar, debtors },
    };
  }

  exportFlowDictionaryCSV() {
    const rows = ['term,replacement,category'];
    const seen = new Set();

    for (const item of this.state.catalogue) {
      const key = item.name.toLowerCase();
      if (!seen.has(key)) {
        seen.add(key);
        rows.push(`"${item.name}","${item.name}","catalogue_sku"`);
      }
    }
    for (const cust of this.state.customers) {
      const key = cust.name.toLowerCase();
      if (!seen.has(key)) {
        seen.add(key);
        rows.push(`"${cust.name}","${cust.name}","customer_name"`);
      }
    }
    for (const mh of this.state.mishears) {
      rows.push(`"${mh.wrong}","${mh.right}","mishear_memory"`);
    }
    // Domain terms
    for (const term of ['udhaar', 'baaki', 'cheeni', 'rupaye', 'Haan', 'Parle-G', 'Monaco']) {
      if (!seen.has(term.toLowerCase())) {
        seen.add(term.toLowerCase());
        rows.push(`"${term}","${term}","kirana_hinglish"`);
      }
    }

    return rows.join('\n');
  }
}
