/**
 * Deterministic validator and date/math engine for Munim.
 * Rule: AI never does arithmetic; all ledger math and date disambiguation happen here.
 */

const WEEKDAYS = {
  sunday: 0,
  ravivar: 0,
  itwar: 0,
  monday: 1,
  somvar: 1,
  tuesday: 2,
  mangalvar: 2,
  wednesday: 3,
  budhvar: 3,
  thursday: 4,
  guruvar: 4,
  veervar: 4,
  friday: 5,
  shukravar: 5,
  saturday: 6,
  shanivar: 6,
};

/**
 * Format a Date object as YYYY-MM-DD in local time.
 */
export function toISODate(date) {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, '0');
  const d = String(date.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

/**
 * Disambiguate relative Hinglish/English dates, especially "kal" (yesterday vs tomorrow).
 * @param {string} text
 * @param {Date} [refDate]
 * @returns {{ isoDate: string, label: string, disambiguated: boolean }}
 */
export function resolveDateFromText(text, refDate = new Date()) {
  const lower = String(text || '').toLowerCase();
  const base = new Date(refDate.getFullYear(), refDate.getMonth(), refDate.getDate());

  // Check explicit weekday names first
  for (const [dayName, targetDay] of Object.entries(WEEKDAYS)) {
    if (new RegExp(`\\b${dayName}\\b`, 'i').test(lower)) {
      const currentDay = base.getDay();
      let diff = (targetDay - currentDay + 7) % 7;
      if (diff === 0) diff = 7; // next occurrence
      const result = new Date(base);
      result.setDate(base.getDate() + diff);
      return {
        isoDate: toISODate(result),
        label: dayName.charAt(0).toUpperCase() + dayName.slice(1),
        disambiguated: false,
      };
    }
  }

  // "parso" (day after tomorrow in promise/future context, or 2 days ago in past)
  if (/\bparso\b/i.test(lower)) {
    const isPast = /\b(tha|the|thi|liya|diya|gaya|last)\b/i.test(lower);
    const result = new Date(base);
    result.setDate(base.getDate() + (isPast ? -2 : 2));
    return {
      isoDate: toISODate(result),
      label: isPast ? 'Parso (2 days ago)' : 'Parso (in 2 days)',
      disambiguated: true,
    };
  }

  // "kal" = yesterday OR tomorrow depending on tense
  if (/\bkal\b/i.test(lower)) {
    const isPast = /\b(tha|the|thi|liya|diya|gaya|aaya|yesterday)\b/i.test(lower);
    const result = new Date(base);
    result.setDate(base.getDate() + (isPast ? -1 : 1));
    return {
      isoDate: toISODate(result),
      label: isPast ? 'Kal (Yesterday)' : 'Kal (Tomorrow)',
      disambiguated: true,
    };
  }

  if (/\b(aaj|today)\b/i.test(lower)) {
    return {
      isoDate: toISODate(base),
      label: 'Aaj (Today)',
      disambiguated: false,
    };
  }

  // Default: 3 days from now if unspecified in a promise
  const fallback = new Date(base);
  fallback.setDate(base.getDate() + 3);
  return {
    isoDate: toISODate(fallback),
    label: 'In 3 days',
    disambiguated: false,
  };
}

/**
 * Validate a parsed sale/udhaar transaction deterministically.
 * @param {object} draft
 * @param {Array} catalogue
 */
export function validateSaleDraft(draft, catalogue = []) {
  const errors = [];
  const warnings = [];

  if (!draft.customerName || draft.customerName.trim().length === 0) {
    errors.push('Customer name is missing. Please say the customer name.');
  }

  const total = Number(draft.total);
  if (!Number.isFinite(total) || total <= 0) {
    errors.push('Total amount must be greater than 0.');
  }

  let cash = Number(draft.cash ?? 0);
  let upi = Number(draft.upi ?? 0);
  let credit = draft.credit !== undefined && draft.credit !== null ? Number(draft.credit) : null;

  if (!Number.isFinite(cash) || cash < 0 || !Number.isFinite(upi) || upi < 0) {
    errors.push('Cash and UPI amounts cannot be negative.');
  }

  // If "baaki udhaar" or credit was not explicitly stated, compute deterministically
  if (credit === null || draft.remainderIsCredit) {
    credit = Math.max(0, total - cash - upi);
  }

  if (!Number.isFinite(credit) || credit < 0) {
    errors.push('Credit (udhaar) amount cannot be negative.');
  }

  // Strict arithmetic invariant: cash + upi + credit === total
  if (errors.length === 0 && Math.abs(cash + upi + credit - total) > 0.01) {
    errors.push(
      `Math mismatch: Cash (₹${cash}) + UPI (₹${upi}) + Udhaar (₹${credit}) = ₹${cash + upi + credit}, which does not equal Total (₹${total}). Please correct by voice.`
    );
  }

  // Check item existence in catalogue if items were specified
  const normalizedCatalogue = catalogue.map((item) => ({
    ...item,
    matchKeys: [item.name, ...(item.aliases || [])].map((k) => k.toLowerCase()),
  }));

  const validatedItems = (draft.items || []).map((entry) => {
    const key = (entry.name || '').toLowerCase();
    const matched = normalizedCatalogue.find(
      (c) => c.matchKeys.some((mk) => mk === key || key.includes(mk) || mk.includes(key))
    );
    if (!matched && entry.name) {
      warnings.push(`"${entry.name}" is not in your Shelf Walk catalogue yet (will auto-add).`);
    }
    return {
      name: matched ? matched.name : entry.name,
      qty: entry.qty ?? 1,
      unit: entry.unit || (matched ? matched.unit : 'unit'),
      inCatalogue: Boolean(matched),
    };
  });

  const valid = errors.length === 0;
  const itemSummary =
    validatedItems.length > 0
      ? validatedItems.map((i) => `${i.qty} ${i.unit} ${i.name}`).join(', ')
      : 'items';

  const readBackText = valid
    ? `${draft.customerName}: ${itemSummary}, total ${total} rupaye, ${cash} cash, ${upi} UPI, ${credit} udhaar. Save karun?`
    : errors[0];

  return {
    valid,
    errors,
    warnings,
    normalized: {
      customerName: draft.customerName,
      items: validatedItems,
      total,
      cash,
      upi,
      credit,
      rawTranscript: draft.rawTranscript,
      corrections: draft.corrections || [],
    },
    readBackText,
  };
}

/**
 * Validate a customer repayment promise.
 */
export function validatePromiseDraft(draft) {
  const errors = [];
  const amount = Number(draft.amount);

  if (!Number.isFinite(amount) || amount <= 0) {
    errors.push('Promise amount must be greater than 0. Example: "Sunday ko 300 de dunga".');
  }

  if (!draft.dueDate) {
    errors.push('Repayment date could not be understood.');
  }

  const valid = errors.length === 0;
  const readBackText = valid
    ? `Aapne ${draft.dateLabel} (${draft.dueDate}) ko ${amount} rupaye dene ka wada kiya hai. Confirm karein?`
    : errors[0];

  return {
    valid,
    errors,
    normalized: {
      amount,
      dueDate: draft.dueDate,
      dateLabel: draft.dateLabel,
      rawTranscript: draft.rawTranscript,
    },
    readBackText,
  };
}

/**
 * Validate a shop expense entry.
 */
export function validateExpenseDraft(draft) {
  const errors = [];
  const amount = Number(draft.amount);
  if (!Number.isFinite(amount) || amount <= 0) {
    errors.push('Expense amount must be greater than 0.');
  }
  const title = (draft.title || '').trim() || 'Shop Expense';
  const mode = draft.paymentMode === 'upi' ? 'upi' : 'cash';
  const valid = errors.length === 0;
  return {
    valid,
    errors,
    normalized: {
      title,
      amount,
      paymentMode: mode,
      rawTranscript: draft.rawTranscript,
    },
    readBackText: valid
      ? `Expense: ${title}, ₹${amount} (${mode.toUpperCase()}). Save karun?`
      : errors[0],
  };
}

/**
 * Validate a stock/inventory addition.
 */
export function validateStockDraft(draft) {
  const errors = [];
  const qty = Number(draft.qty);
  if (!Number.isFinite(qty) || qty <= 0) {
    errors.push('Stock quantity must be greater than 0. Example: "10 kilo rice stock add maadu".');
  }
  if (!draft.itemName || !draft.itemName.trim()) {
    errors.push('Item name is missing.');
  }
  const valid = errors.length === 0;
  return {
    valid,
    errors,
    normalized: {
      itemName: draft.itemName,
      qty,
      unit: draft.unit || 'pcs',
      rawTranscript: draft.rawTranscript,
    },
    readBackText: valid
      ? `Inventory: ${qty} ${draft.unit || 'pcs'} ${draft.itemName} stock mein add karun?`
      : errors[0],
  };
}
