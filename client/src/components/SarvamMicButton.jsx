import React, { useRef, useState } from 'react';
import { MicIcon } from './Icons.jsx';

export default function SarvamMicButton({ language = 'hi-IN', onTranscript, label = 'Sarvam Mic' }) {
  const [recording, setRecording] = useState(false);
  const [busy, setBusy] = useState(false);
  const recorderRef = useRef(null);
  const chunksRef = useRef([]);

  async function startRecording() {
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      const mimeType = MediaRecorder.isTypeSupported('audio/webm') ? 'audio/webm' : 'audio/mp4';
      const recorder = new MediaRecorder(stream, { mimeType });
      chunksRef.current = [];

      recorder.ondataavailable = (e) => {
        if (e.data.size > 0) chunksRef.current.push(e.data);
      };

      recorder.onstop = async () => {
        stream.getTracks().forEach((t) => t.stop());
        const blob = new Blob(chunksRef.current, { type: mimeType });
        setBusy(true);
        try {
          const base64 = await blobToBase64(blob);
          const res = await fetch('/api/sarvam/stt', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ audioBase64: base64, mimeType, language }),
          });
          const data = await res.json();
          if (data.transcript) {
            onTranscript(data.transcript);
          } else if (data.fallback) {
            alert('Sarvam API key not set yet. Click "Sarvam API Key" in the top bar or use Wispr Flow directly in the text box.');
          } else if (data.error) {
            alert(data.error);
          }
        } finally {
          setBusy(false);
        }
      };

      recorderRef.current = recorder;
      recorder.start();
      setRecording(true);
    } catch {
      alert('Microphone permission denied or unavailable.');
    }
  }

  function stopRecording() {
    if (recorderRef.current && recording) {
      recorderRef.current.stop();
      setRecording(false);
    }
  }

  return (
    <button
      type="button"
      className={`btn ${recording ? 'btn-accent' : 'btn-outline'}`}
      disabled={busy}
      onClick={recording ? stopRecording : startRecording}
      title="Record speech with Sarvam Saaras STT"
      aria-label={busy ? 'Transcribing speech' : recording ? 'Stop recording and transcribe' : label}
    >
      <MicIcon size={16} />
      <span>{busy ? 'Transcribing...' : recording ? 'Stop & Transcribe' : label}</span>
    </button>
  );
}

function blobToBase64(blob) {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onloadend = () => {
      const result = String(reader.result || '');
      resolve(result.split(',')[1] || '');
    };
    reader.onerror = reject;
    reader.readAsDataURL(blob);
  });
}
