/**
 * Universal Voice AI & Speech Parser Bridge for Munim Kirana
 * 
 * Works in two modes:
 * 1. AI API Mode (OpenAI Whisper / Sarvam AI / Gemini / Custom LLM endpoint if configured)
 * 2. Deterministic Multilingual NLP fallback (Hindi, Hinglish, English)
 * 
 * Handles:
 * - Udhaar / Credit addition: e.g. "Ramesh ne 500 udhaar liya", "Ramesh ne paanch sau udhar liya", "add 300 udhaar for Suresh"
 * - Payment / Settlement: e.g. "Ramesh ne 500 de diya", "Suresh paid 200", "Ramesh ne hisab clear kiya", "jama kiya"
 */

// Number mapping for Hindi spoken words
const HINDI_NUMBER_WORDS = {
  'ek': 1, 'do': 2, 'teen': 3, 'char': 4, 'panch': 5, 'paanch': 5,
  'chhe': 6, 'saat': 7, 'aath': 8, 'nau': 9, 'das': 10,
  'gyarah': 11, 'barah': 12, 'terah': 13, 'chaudah': 14, 'pandrah': 15,
  'solah': 16, 'satrah': 17, 'atharah': 18, 'unnis': 19, 'bees': 20,
  'sau': 100, 'hazaar': 1000, 'hazar': 1000, 'lakh': 100000
};

export function extractSpokenAmount(text) {
  if (!text) return null;
  const str = String(text).toLowerCase();

  // 1. Direct digits (e.g. 500, ₹500, 500rs, 500 rupaye)
  const digitMatch = str.match(/(?:₹|rs\.?|rupaye|rupees)?\s*(\d+(?:\.\d+)?)\s*(?:₹|rs\.?|rupaye|rupees)?/i);
  if (digitMatch && digitMatch[1]) {
    return parseFloat(digitMatch[1]);
  }

  // 2. Spoken Hindi number phrases: "panch sau", "paanch sau", "do hazar"
  for (const [word, val] of Object.entries(HINDI_NUMBER_WORDS)) {
    if (str.includes(word + ' sau')) {
      return val * 100;
    }
    if (str.includes(word + ' hazar') || str.includes(word + ' hazaar')) {
      return val * 1000;
    }
  }

  // 3. Single words: "panch" -> 5 or default contextual multiplier if stated as "panch" (often means 5 or 500 in spoken slang)
  for (const [word, val] of Object.entries(HINDI_NUMBER_WORDS)) {
    const wordRegex = new RegExp(`\\b${word}\\b`, 'i');
    if (wordRegex.test(str)) {
      return val;
    }
  }

  return null;
}

export function extractCustomerName(text) {
  if (!text) return 'Customer';
  const str = String(text).trim();

  // Pattern A: "Ramesh ne ...", "Rakesh ne ..."
  const neMatch = str.match(/^([A-Za-z\u0900-\u097F]+)\s+(?:ne|ko|se)\b/i);
  if (neMatch && neMatch[1]) {
    return capitalize(neMatch[1]);
  }

  // Pattern B: "... for Suresh", "... to Ramesh"
  const forMatch = str.match(/\b(?:for|to|from)\s+([A-Za-z\u0900-\u097F]+)\b/i);
  if (forMatch && forMatch[1]) {
    return capitalize(forMatch[1]);
  }

  // Pattern C: First capitalized word
  const firstWord = str.split(/\s+/)[0];
  if (firstWord && !['add', 'record', 'payment', 'udhaar', 'credit'].includes(firstWord.toLowerCase())) {
    return capitalize(firstWord);
  }

  return 'Customer';
}

function capitalize(s) {
  if (!s) return '';
  return s.charAt(0).toUpperCase() + s.slice(1);
}

/**
 * Universal voice intent parser.
 * Works seamlessly with any future AI speech-to-text API (Sarvam/OpenAI/Gemini).
 */
export function parseVoiceIntent(transcript) {
  if (!transcript || typeof transcript !== 'string') {
    return null;
  }

  const raw = transcript.trim();
  const lower = raw.toLowerCase();

  const customer = extractCustomerName(raw);
  const amount = extractSpokenAmount(raw) || 500;

  // 1. PAYMENT / COLLECTION / DE DIYA / CLEAR KIYA
  // e.g., "Ramesh ne 500 de diya", "Suresh paid 200", "Jama kiya", "wapas kiya", "clear kiya"
  const isPayment = /\b(de\s+diya|diya|diye|paid|pay|jama|jama\s+kiya|wapas|clear|hisab\s+clear|chukta)\b/i.test(lower);

  // 2. UDHAAR / CREDIT / LIYA / BAAKI
  // e.g., "Ramesh ne 500 udhaar liya", "udhar", "credit liya", "baaki"
  const isCredit = /\b(udhaar|udhar|liya|liye|credit|baaki|khata\s+likho|likho)\b/i.test(lower);

  if (isPayment) {
    return {
      type: 'payment',
      customer,
      amount,
      note: 'Payment settled via Voice',
      rawText: raw,
      status: 'paid',
      timestamp: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })
    };
  }

  if (isCredit) {
    return {
      type: 'credit',
      customer,
      amount,
      note: 'Udhaar added via Voice',
      rawText: raw,
      status: 'pending',
      timestamp: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })
    };
  }

  // Default to credit if customer and amount found
  return {
    type: 'credit',
    customer,
    amount,
    note: 'Voice entry',
    rawText: raw,
    status: 'pending',
    timestamp: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })
  };
}

/**
 * Pluggable function ready for live external AI Speech-To-Text / LLM API.
 * When you provide an API key (e.g. Sarvam / OpenAI Whisper / Gemini),
 * this function sends the audio blob to the endpoint and returns the parsed intent.
 */
export async function sendAudioToAiService(audioBlob, apiKey = null, endpointUrl = null) {
  // If an external endpoint is configured, forward audio to AI service:
  if (endpointUrl && apiKey) {
    const formData = new FormData();
    formData.append('audio', audioBlob);
    
    const response = await fetch(endpointUrl, {
      method: 'POST',
      headers: {
        'Authorization': `Bearer ${apiKey}`
      },
      body: formData
    });

    const data = await response.json();
    return parseVoiceIntent(data.transcript || data.text || '');
  }

  // Default mock/offline simulation:
  return null;
}
