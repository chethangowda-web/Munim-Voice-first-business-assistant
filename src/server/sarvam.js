/**
 * Sarvam AI client for Indian-language Speech-to-Text (Saaras) and Text-to-Speech (Bulbul).
 * Uses SARVAM_API_KEY from environment or runtime config.
 */

export const SARVAM_LANGUAGES = [
  { code: 'hi-IN', label: 'Hindi / Hinglish (hi-IN)' },
  { code: 'kn-IN', label: 'Kannada (kn-IN)' },
  { code: 'ta-IN', label: 'Tamil (ta-IN)' },
  { code: 'te-IN', label: 'Telugu (te-IN)' },
  { code: 'bn-IN', label: 'Bengali (bn-IN)' },
  { code: 'mr-IN', label: 'Marathi (mr-IN)' },
  { code: 'gu-IN', label: 'Gujarati (gu-IN)' },
  { code: 'ml-IN', label: 'Malayalam (ml-IN)' },
  { code: 'pa-IN', label: 'Punjabi (pa-IN)' },
  { code: 'od-IN', label: 'Odia (od-IN)' },
  { code: 'en-IN', label: 'Indian English (en-IN)' },
];

const LEGACY_LANG_MAP = {
  hinglish: 'hi-IN',
  hindi: 'hi-IN',
  kannada: 'kn-IN',
  tamil: 'ta-IN',
  telugu: 'te-IN',
  bengali: 'bn-IN',
  marathi: 'mr-IN',
  gujarati: 'gu-IN',
  malayalam: 'ml-IN',
  punjabi: 'pa-IN',
  odia: 'od-IN',
  english: 'en-IN',
};

export function normalizeSarvamLang(lang) {
  if (!lang) return 'hi-IN';
  if (SARVAM_LANGUAGES.some((l) => l.code === lang)) return lang;
  return LEGACY_LANG_MAP[String(lang).toLowerCase()] || 'hi-IN';
}

function getApiKey() {
  return process.env.SARVAM_API_KEY || '';
}

export function hasSarvamApiKey() {
  return Boolean(getApiKey());
}

/**
 * Translate text into any of the 11 Sarvam Indian languages.
 */
export async function sarvamTranslate({ text, targetLanguage = 'hi-IN', sourceLanguage = 'en-IN' }) {
  const apiKey = getApiKey();
  if (!apiKey) return { fallback: true, translatedText: text };
  const targetCode = normalizeSarvamLang(targetLanguage);
  if (targetCode === 'en-IN' || targetCode === 'hi-IN') {
    return { fallback: false, translatedText: text, targetCode };
  }

  try {
    const response = await fetch('https://api.sarvam.ai/translate', {
      method: 'POST',
      headers: {
        'api-subscription-key': apiKey,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        input: String(text || '').slice(0, 500),
        source_language_code: sourceLanguage,
        target_language_code: targetCode,
      }),
    });
    if (!response.ok) return { fallback: true, translatedText: text };
    const data = await response.json();
    return {
      fallback: false,
      translatedText: data.translated_text || text,
      targetCode,
    };
  } catch {
    return { fallback: true, translatedText: text };
  }
}

/**
 * Call Sarvam Bulbul TTS API -> translates if regional Indian language, then returns base64 WAV.
 */
export async function sarvamTextToSpeech({ text, language = 'hi-IN' }) {
  const apiKey = getApiKey();
  if (!apiKey) {
    return { fallback: true, reason: 'SARVAM_API_KEY not configured' };
  }
  const targetLanguageCode = normalizeSarvamLang(language);
  const translated = await sarvamTranslate({ text, targetLanguage: targetLanguageCode });
  const spokenText = translated.translatedText || text;

  const response = await fetch('https://api.sarvam.ai/text-to-speech', {
    method: 'POST',
    headers: {
      'api-subscription-key': apiKey,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({
      text: String(spokenText || '').slice(0, 500),
      target_language_code: targetLanguageCode,
      model: 'bulbul:v3',
    }),
  });

  if (!response.ok) {
    const errText = await response.text();
    throw new Error(`Sarvam TTS error (${response.status}): ${errText}`);
  }

  const data = await response.json();
  const audioBase64 = data.audios?.[0] || null;
  if (!audioBase64) {
    throw new Error('Sarvam TTS returned empty audio');
  }
  return {
    fallback: false,
    audioBase64,
    language: targetLanguageCode,
    translatedText: spokenText,
  };
}

/**
 * Call Sarvam Saaras STT API using base64 audio from browser MediaRecorder.
 */
export async function sarvamSpeechToText({ audioBase64, mimeType = 'audio/webm', language = 'hi-IN' }) {
  const apiKey = getApiKey();
  if (!apiKey) {
    return { fallback: true, reason: 'SARVAM_API_KEY not configured' };
  }
  const languageCode = normalizeSarvamLang(language);
  const buffer = Buffer.from(audioBase64, 'base64');
  const ext = mimeType.includes('wav') ? 'wav' : mimeType.includes('mp4') ? 'm4a' : 'webm';
  const blob = new Blob([buffer], { type: mimeType });

  const form = new FormData();
  form.append('file', blob, `dictation.${ext}`);
  form.append('model', 'saaras:v4');
  form.append('language_code', languageCode);
  form.append('mode', 'codemix');

  const response = await fetch('https://api.sarvam.ai/speech-to-text', {
    method: 'POST',
    headers: {
      'api-subscription-key': apiKey,
    },
    body: form,
  });

  if (!response.ok) {
    const errText = await response.text();
    throw new Error(`Sarvam STT error (${response.status}): ${errText}`);
  }

  const data = await response.json();
  return {
    fallback: false,
    transcript: data.transcript || '',
    languageCode: data.language_code || languageCode,
  };
}
