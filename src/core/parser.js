/**
 * Hybrid Hinglish/English Voice Parser for Munim.
 * Handles self-corrections ("90... nahi, 95", "Monaco, not Parle-G"),
 * sales, shelf walks, voice queries, reminders, and customer promises.
 */

import { resolveDateFromText } from './validator.js';

/**
 * Apply spoken self-corrections before parsing entities.
 * Supports:
 *  - "90... nahi, 95" / "90 nahi 95" / "90, sorry 95"
 *  - "Monaco, not Parle-G" -> replaces Parle-G with Monaco & logs mishear
 *  - "Parle-G nahi, Monaco" -> replaces Parle-G with Monaco & logs mishear
 */
export function applySelfCorrections(rawText) {
  let text = String(rawText || '').trim();
  const corrections = [];
  const mishears = [];

  // 1. Numeric self-correction: "90... nahi, 95" or "90 nahi 95"
  text = text.replace(
    /(\d+(?:\.\d+)?)\s*(?:\.{2,}|,)?\s*(?:nahi|nahin|sorry|matlab|i mean)\s*,?\s*(\d+(?:\.\d+)?)/gi,
    (_, oldNum, newNum) => {
      corrections.push({ type: 'number', from: oldNum, to: newNum });
      return newNum;
    }
  );

  // 2. "X, not Y" pattern (e.g., "Monaco, not Parle-G")
  const notPattern = /\b([a-zA-Z0-9-]+)\s*,\s*not\s+([a-zA-Z0-9-]+)\b/gi;
  text = text.replace(notPattern, (_, rightWord, wrongWord) => {
    const right = rightWord.trim();
    const wrong = wrongWord.trim();
    mishears.push({ wrong, right });
    corrections.push({ type: 'item', from: wrong, to: right });
    return right;
  });

  // 3. "Y nahi, X" pattern (e.g., "Parle-G nahi, Monaco")
  const hindiNotPattern = /\b([a-zA-Z0-9-]+)\s+(?:nahi|nahin)\s*,\s*([a-zA-Z0-9-]+)\b/gi;
  text = text.replace(hindiNotPattern, (full, wrongWord, rightWord) => {
    if (/^\d+$/.test(wrongWord) || /^\d+$/.test(rightWord)) return full;
    mishears.push({ wrong: wrongWord.trim(), right: rightWord.trim() });
    corrections.push({ type: 'item', from: wrongWord.trim(), to: rightWord.trim() });
    return rightWord.trim();
  });

  return { cleanedText: text, corrections, mishears };
}

/**
 * Detect high-level intent from transcript when mode === 'auto'.
 */
export function detectIntent(text, mode = 'auto') {
  if (mode && mode !== 'auto') return mode;
  const lower = text.toLowerCase();

  if (/\b(stock\s+add|add\s+stock|add\s+maadu|stock\s+maadu)\b/i.test(lower)) {
    return 'stock';
  }
  if (/\b(expense|kharcha|kharch|bill\s+paid|rent\s+paid|bijli)\b/i.test(lower)) {
    return 'expense';
  }
  if (/\b(shelf walk|catalogue|catalog|add item|rate list)\b/i.test(lower)) {
    return 'shelf';
  }
  if (/\b(ne\s+\d+.*(?:diya|diye|paid|jama|wapas|kottidini|kotte)|paid\s+\d+|received\s+\d+)\b/i.test(lower)) {
    return 'payment';
  }
  if (/\b(reminder|yaad|bhej|bhejo|message)\b/i.test(lower)) {
    return 'reminder';
  }
  if (/\b(kiska|kitni|kitna|baaki|bikri|total|balance|dues|hisab|summary|eshtu|yaaru)\b/i.test(lower) && !/\b(udhaar|cash|upi)\b/i.test(lower)) {
    return 'query';
  }
  if (/\b(aaj ki bikri|kiska udhaar)\b/i.test(lower)) {
    return 'query';
  }
  // Standalone mishear correction with no numbers
  if (
    (/\bnot\b/i.test(lower) || /\bnahi\b/i.test(lower)) &&
    !/\d+/.test(lower)
  ) {
    return 'correction';
  }
  return 'sale';
}

/**
 * Parse a Hinglish/English sale transcript.
 * Example: "Raju ko 2 kilo cheeni, 90 rupaye, 50 cash, baaki udhaar."
 */
export function parseSaleTranscript(rawText, catalogue = []) {
  const { cleanedText, corrections, mishears } = applySelfCorrections(rawText);
  const text = cleanedText;

  // Extract customer name: word(s) before "ko" or at start before numbers
  let customerName = '';
  const koMatch = text.match(/^([A-Za-z]+(?:\s+[A-Za-z]+)?)\s+ko\b/i);
  if (koMatch) {
    customerName = capitalize(koMatch[1].trim());
  } else {
    const startMatch = text.match(/^([A-Za-z]+)\b/);
    if (startMatch && !/^(ek|do|teen|char|paanch|cash|total)$/i.test(startMatch[1])) {
      customerName = capitalize(startMatch[1].trim());
    }
  }

  // Extract total amount: "<num> rupaye" or "<num> rs" or "total <num>"
  let total = null;
  const totalPatterns = [
    /total\s*(?:is|hai)?\s*(\d+(?:\.\d+)?)/i,
    /(\d+(?:\.\d+)?)\s*(?:rupaye|rupees|rs|₹)/i,
  ];
  for (const pat of totalPatterns) {
    const m = text.match(pat);
    if (m) {
      total = Number(m[1]);
      break;
    }
  }

  // Extract cash: "<num> cash" or "cash <num>"
  let cash = 0;
  const cashMatch =
    text.match(/(\d+(?:\.\d+)?)\s*cash\b/i) ||
    text.match(/\bcash\s*(\d+(?:\.\d+)?)/i);
  if (cashMatch) {
    cash = Number(cashMatch[1]);
  }

  // Extract UPI: "<num> upi" or "upi <num>"
  let upi = 0;
  const upiMatch =
    text.match(/(\d+(?:\.\d+)?)\s*upi\b/i) ||
    text.match(/\bupi\s*(\d+(?:\.\d+)?)/i);
  if (upiMatch) {
    upi = Number(upiMatch[1]);
  }

  // Extract explicit credit/udhaar: "<num> udhaar" or "baaki udhaar"
  let credit = null;
  let remainderIsCredit = false;
  if (/\bbaaki\s+udhaar\b|\bbaaki\b|\bremaining\s+credit\b/i.test(text)) {
    remainderIsCredit = true;
  } else {
    const creditMatch =
      text.match(/(\d+(?:\.\d+)?)\s*(?:udhaar|udhar|credit)\b/i) ||
      text.match(/\b(?:udhaar|udhar|credit)\s*(\d+(?:\.\d+)?)/i);
    if (creditMatch) {
      credit = Number(creditMatch[1]);
      if (total === null && cash === 0 && upi === 0) {
        total = credit;
      }
    }
  }

  // Fallback total if only cash/upi is mentioned
  if (total === null && (cash > 0 || upi > 0) && credit === null) {
    total = cash + upi;
  } else if (total === null && (cash > 0 || upi > 0) && credit !== null) {
    total = cash + upi + credit;
  }

  // Extract items: "<qty> <unit?> <itemName>"
  const items = [];
  const itemRegex = /(\d+(?:\.\d+)?)\s*(kilo|kg|gram|g|packet|pack|piece|pcs|bottle|liter|litre|l)?\s+([a-zA-Z][a-zA-Z0-9-]*)/gi;
  let match;
  while ((match = itemRegex.exec(text)) !== null) {
    const qty = Number(match[1]);
    const unit = match[2] ? match[2].toLowerCase() : 'pcs';
    const candidate = match[3];
    // Skip currency/payment keywords
    if (/^(rupaye|rupees|rs|cash|udhaar|udhar|credit|total|baaki)$/i.test(candidate)) {
      continue;
    }
    items.push({
      name: matchCatalogueName(candidate, catalogue) || capitalize(candidate),
      qty,
      unit,
    });
  }

  // If no qty+item matched, check if any catalogue item name appears in text
  if (items.length === 0 && catalogue.length > 0) {
    const lower = text.toLowerCase();
    for (const catItem of catalogue) {
      if (lower.includes(catItem.name.toLowerCase())) {
        items.push({ name: catItem.name, qty: 1, unit: catItem.unit || 'pcs' });
        break;
      }
    }
  }

  return {
    intent: 'sale',
    customerName,
    items,
    total,
    cash,
    upi,
    credit,
    remainderIsCredit,
    rawTranscript: rawText,
    cleanedTranscript: cleanedText,
    corrections,
    mishears,
  };
}

/**
 * Parse shop expense ("500 rupaye bijli bill expense cash")
 */
export function parseExpenseTranscript(rawText) {
  const { cleanedText, corrections } = applySelfCorrections(rawText);
  const amountMatch = cleanedText.match(/(\d+(?:\.\d+)?)/);
  const amount = amountMatch ? Number(amountMatch[1]) : null;
  const paymentMode = /\bupi\b/i.test(cleanedText) ? 'upi' : 'cash';

  const title = cleanedText
    .replace(/\d+(?:\.\d+)?/g, '')
    .replace(/\b(rupaye|rupees|rs|₹|expense|kharcha|kharch|cash|upi|paid|for)\b/gi, '')
    .replace(/\s+/g, ' ')
    .trim();

  return {
    intent: 'expense',
    title: capitalize(title || 'Shop Expense'),
    amount,
    paymentMode,
    rawTranscript: rawText,
    corrections,
  };
}

/**
 * Parse stock addition ("10 kilo rice stock add maadu")
 */
export function parseStockTranscript(rawText, catalogue = []) {
  const { cleanedText, corrections } = applySelfCorrections(rawText);
  const m = cleanedText.match(
    /(\d+(?:\.\d+)?)\s*(kilo|kg|gram|g|packet|pack|piece|pcs|bottle|liter|litre|l)?\s+([a-zA-Z0-9-]+(?:\s+[a-zA-Z0-9-]+)?)/i
  );
  let qty = null;
  let unit = 'pcs';
  let itemName = '';
  if (m) {
    qty = Number(m[1]);
    unit = (m[2] || 'pcs').toLowerCase();
    itemName = m[3]
      .replace(/\b(stock|add|maadu|karo|mein)\b/gi, '')
      .trim();
    itemName = matchCatalogueName(itemName, catalogue) || capitalize(itemName);
  }
  return {
    intent: 'stock',
    itemName,
    qty,
    unit,
    rawTranscript: rawText,
    corrections,
  };
}

/**
 * Parse Shelf Walk dictation into catalogue items.
 * Example: "Parle-G 10 rupaye, Monaco 20 rupaye, Cheeni 45 rupaye kilo"
 */
export function parseShelfWalkTranscript(rawText) {
  const { cleanedText, corrections, mishears } = applySelfCorrections(rawText);
  const stripped = cleanedText.replace(/^shelf\s*walk\s*:?\s*/i, '');
  const segments = stripped.split(/[,;\n]+/).map((s) => s.trim()).filter(Boolean);

  const items = [];
  for (const seg of segments) {
    const m = seg.match(/^([a-zA-Z0-9\s-]+?)\s+(\d+(?:\.\d+)?)\s*(?:rupaye|rs|₹)?(?:\s*(?:per|\/)?\s*(kilo|kg|packet|pcs|bottle|litre|liter))?/i);
    if (m) {
      items.push({
        name: capitalize(m[1].trim()),
        price: Number(m[2]),
        unit: (m[3] || 'pcs').toLowerCase(),
      });
    }
  }

  return {
    intent: 'shelf',
    items,
    rawTranscript: rawText,
    cleanedTranscript: cleanedText,
    corrections,
    mishears,
  };
}

/**
 * Parse voice query ("kiska udhaar baaki hai?", "aaj ki bikri kitni?")
 */
export function parseQueryTranscript(rawText) {
  const lower = String(rawText || '').toLowerCase();
  let queryType = 'dues_all';

  if (/\b(bikri|sales|aaj ki|today|summary|hisab)\b/i.test(lower)) {
    queryType = 'sales_today';
  } else if (/\b(promise|wada|due|aaj|kal)\b/i.test(lower)) {
    queryType = 'promises_due';
  }

  // Check if a specific customer name is mentioned
  const nameMatch = lower.match(/\b([a-z]+)\s+ka\s+(?:udhaar|balance|hisab|kitna)/i);
  const customerName = nameMatch ? capitalize(nameMatch[1]) : null;
  if (customerName && customerName.toLowerCase() !== 'aaj') {
    queryType = 'customer_balance';
  }

  return {
    intent: 'query',
    queryType,
    customerName,
    rawTranscript: rawText,
  };
}

/**
 * Parse reminder request ("Raju ko reminder bhej do")
 */
export function parseReminderTranscript(rawText) {
  const lower = String(rawText || '').toLowerCase();
  let tier = 'soft';
  if (/\bfinal\b|\blast\b|\baakhri\b/i.test(lower)) tier = 'final';
  else if (/\bfirm\b|\bsakht\b|\bstrict\b/i.test(lower)) tier = 'firm';

  const koMatch = String(rawText || '').match(/\b([A-Za-z]+)\s+ko\b/i);
  const customerName = koMatch ? capitalize(koMatch[1]) : '';

  return {
    intent: 'reminder',
    customerName,
    tier,
    rawTranscript: rawText,
  };
}

/**
 * Parse customer payment / settlement ("Raju ne 200 cash diya")
 */
export function parsePaymentTranscript(rawText) {
  const { cleanedText, corrections } = applySelfCorrections(rawText);
  const nameMatch = cleanedText.match(/^([A-Za-z]+(?:\s+[A-Za-z]+)?)\s+(?:ne|paid|gave)\b/i);
  const customerName = nameMatch ? capitalize(nameMatch[1].trim()) : '';
  const amountMatch = cleanedText.match(/(\d+(?:\.\d+)?)/);
  const amount = amountMatch ? Number(amountMatch[1]) : null;
  return {
    intent: 'payment',
    customerName,
    amount,
    rawTranscript: rawText,
    corrections,
  };
}

/**
 * Parse customer 2nd-phone repayment promise ("Sunday ko 300 de dunga")
 */
export function parsePromiseTranscript(rawText, refDate = new Date()) {
  const { cleanedText, corrections } = applySelfCorrections(rawText);
  const amountMatch = cleanedText.match(/(\d+(?:\.\d+)?)/);
  const amount = amountMatch ? Number(amountMatch[1]) : null;
  const dateInfo = resolveDateFromText(cleanedText, refDate);

  return {
    amount,
    dueDate: dateInfo.isoDate,
    dateLabel: dateInfo.label,
    disambiguated: dateInfo.disambiguated,
    rawTranscript: rawText,
    cleanedTranscript: cleanedText,
    corrections,
  };
}

function matchCatalogueName(candidate, catalogue) {
  const lower = candidate.toLowerCase();
  const found = catalogue.find(
    (c) =>
      c.name.toLowerCase() === lower ||
      (c.aliases || []).some((a) => a.toLowerCase() === lower)
  );
  return found ? found.name : null;
}

function capitalize(str) {
  if (!str) return '';
  return str
    .split(/\s+/)
    .map((w) => w.charAt(0).toUpperCase() + w.slice(1))
    .join(' ');
}
