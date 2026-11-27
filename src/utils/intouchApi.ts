import { InTouchTurn, InTouchVoice } from '../types/intouch';
import { getApiUrl } from './apiBase';
import { stopSpeech } from './speech';

export async function requestInTouchChat(params: {
  seniorName: string;
  topic: string;
  history: InTouchTurn[];
  message: string;
}): Promise<string> {
  const response = await fetch(getApiUrl('/api/intouch/chat'), {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      seniorName: params.seniorName,
      topic: params.topic,
      history: params.history.map((t) => ({ role: t.role, text: t.text })),
      message: params.message,
    }),
  });
  const data = (await response.json()) as { reply?: string; error?: string };
  if (!response.ok || !data.reply) {
    throw new Error(data.error || 'Memory konnte gerade nicht antworten.');
  }
  return data.reply;
}

export async function requestInTouchTts(params: {
  text: string;
  voiceName: InTouchVoice;
  style?: string;
}): Promise<string> {
  const response = await fetch(getApiUrl('/api/intouch/tts'), {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(params),
  });
  const data = (await response.json()) as { audioBase64?: string; error?: string };
  if (!response.ok || !data.audioBase64) {
    throw new Error(data.error || 'Sprachausgabe nicht verfügbar.');
  }
  return data.audioBase64;
}

export async function requestPreserveStory(params: {
  seniorName: string;
  transcript: InTouchTurn[];
}): Promise<{ title: string; topic: string; summary: string; quote: string }> {
  const response = await fetch(getApiUrl('/api/intouch/preserve-story'), {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      seniorName: params.seniorName,
      transcript: params.transcript.map((t) => ({ role: t.role, text: t.text })),
    }),
  });
  const data = (await response.json()) as {
    title?: string;
    topic?: string;
    summary?: string;
    quote?: string;
    error?: string;
  };
  if (!response.ok || !data.title || !data.summary) {
    throw new Error(data.error || 'Geschichte konnte nicht erstellt werden.');
  }
  return {
    title: data.title,
    topic: data.topic || 'Erinnerung',
    summary: data.summary,
    quote: data.quote || '',
  };
}

let activeAudioElement: HTMLAudioElement | null = null;

export function stopInTouchAudio(): void {
  stopSpeech();
  if (activeAudioElement) {
    try {
      activeAudioElement.pause();
      activeAudioElement.src = '';
    } catch {
      // Ignore audio cleanup errors
    }
    activeAudioElement = null;
  }
}

export function playBase64Wav(base64Audio: string): Promise<void> {
  return new Promise((resolve, reject) => {
    stopInTouchAudio();
    const audio = new Audio(`data:audio/wav;base64,${base64Audio}`);
    activeAudioElement = audio;
    audio.onended = () => {
      if (activeAudioElement === audio) {
        activeAudioElement = null;
      }
      resolve();
    };
    audio.onerror = () => {
      if (activeAudioElement === audio) {
        activeAudioElement = null;
      }
      reject(new Error('Audio konnte nicht abgespielt werden.'));
    };
    void audio.play().catch((err) => {
      if (activeAudioElement === audio) {
        activeAudioElement = null;
      }
      reject(err);
    });
  });
}

export function playGentleRingtone(): void {
  if (typeof window === 'undefined') return;
  try {
    const AudioContextClass =
      window.AudioContext ||
      (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (!AudioContextClass) return;
    const ctx = new AudioContextClass();
    const notes = [523.25, 659.25, 783.99];
    notes.forEach((freq, idx) => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(freq, ctx.currentTime + idx * 0.16);
      gain.gain.setValueAtTime(0.08, ctx.currentTime + idx * 0.16);
      gain.gain.exponentialRampToValueAtTime(0.0001, ctx.currentTime + idx * 0.16 + 0.35);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(ctx.currentTime + idx * 0.16);
      osc.stop(ctx.currentTime + idx * 0.16 + 0.36);
    });
    window.setTimeout(() => {
      void ctx.close().catch(() => {});
    }, 1000);
  } catch {
    // Ignore audio context autoplay blocks
  }
}
