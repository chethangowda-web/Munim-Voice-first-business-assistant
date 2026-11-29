/**
 * Sarvam AI Bulbul TTS with automatic browser speechSynthesis fallback.
 */
let currentAudio = null;

export async function speakText(text, lang = 'hi-IN') {
  if (!text || typeof window === 'undefined') return;

  if (currentAudio) {
    try {
      currentAudio.pause();
      currentAudio = null;
    } catch {
      // ignore
    }
  }

  // 1. Try Sarvam Bulbul TTS
  try {
    const res = await fetch('/api/sarvam/tts', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ text, language: lang }),
    });
    if (res.ok) {
      const data = await res.json();
      if (!data.fallback && data.audioBase64) {
        const audio = new Audio(`data:audio/wav;base64,${data.audioBase64}`);
        currentAudio = audio;
        await audio.play();
        return;
      }
    }
  } catch {
    // Fall back to browser speechSynthesis
  }

  // 2. Fallback: Browser Web Speech API
  if (!('speechSynthesis' in window)) return;
  try {
    window.speechSynthesis.cancel();
    const utterance = new SpeechSynthesisUtterance(text);
    utterance.lang = lang.includes('-') ? lang : lang === 'kannada' ? 'kn-IN' : 'hi-IN';
    utterance.rate = 1.02;
    window.speechSynthesis.speak(utterance);
  } catch {
    // ignore
  }
}
