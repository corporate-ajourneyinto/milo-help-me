import { Capacitor, registerPlugin } from '@capacitor/core';

export type VoiceProfileId = 'Kore' | 'Zephyr' | 'Puck';

interface NativeTtsPluginInterface {
  speak(options: {
    text: string;
    rate?: number;
    pitch?: number;
    voiceId?: string;
  }): Promise<void>;
  stop(): Promise<void>;
}

const NativeTts = registerPlugin<NativeTtsPluginInterface>('NativeTts');

const VOICE_PROFILES: Record<VoiceProfileId, { rate: number; pitch: number; slot: number }> = {
  Kore: { rate: 0.86, pitch: 0.96, slot: 0 },
  Zephyr: { rate: 0.94, pitch: 1.2, slot: 1 },
  Puck: { rate: 0.96, pitch: 0.72, slot: 2 },
};

export function speakGermanWithVoice(text: string, voiceId?: VoiceProfileId): void {
  const clean = text.trim();
  if (!clean || typeof window === 'undefined') {
    return;
  }

  const profile = voiceId ? VOICE_PROFILES[voiceId] : { rate: 0.9, pitch: 1.0, slot: 0 };

  if (Capacitor.isNativePlatform()) {
    void NativeTts.speak({
      text: clean,
      rate: profile.rate,
      pitch: profile.pitch,
      voiceId,
    }).catch(() => {
      // Ignore native TTS errors
    });
    return;
  }

  if (!('speechSynthesis' in window)) {
    return;
  }
  try {
    window.speechSynthesis.cancel();
    const utterance = new SpeechSynthesisUtterance(clean);
    utterance.lang = 'de-DE';
    utterance.rate = profile.rate;
    utterance.pitch = profile.pitch;

    if (voiceId) {
      const voices = window.speechSynthesis
        .getVoices()
        .filter((v) => v.lang.toLowerCase().startsWith('de'));
      if (voices.length > 0) {
        utterance.voice = voices[profile.slot % voices.length];
      }
    }

    window.speechSynthesis.speak(utterance);
  } catch {
    // Ignore speech synthesis errors on restricted environments
  }
}

export function speakGerman(text: string): void {
  speakGermanWithVoice(text);
}

export function stopSpeech(): void {
  if (typeof window === 'undefined') {
    return;
  }
  if (Capacitor.isNativePlatform()) {
    void NativeTts.stop().catch(() => {
      // Ignore native TTS errors
    });
    return;
  }
  if ('speechSynthesis' in window) {
    try {
      window.speechSynthesis.cancel();
    } catch {
      // Ignore speech synthesis errors
    }
  }
}

let audioCtx: AudioContext | null = null;

export function playTactileTone(enabled: boolean, pitchHz = 520): void {
  if (!enabled || typeof window === 'undefined') {
    return;
  }
  try {
    const AudioContextClass =
      window.AudioContext ||
      (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (!AudioContextClass) {
      return;
    }
    if (!audioCtx) {
      audioCtx = new AudioContextClass();
    }
    if (audioCtx.state === 'suspended') {
      void audioCtx.resume();
    }
    const osc = audioCtx.createOscillator();
    const gain = audioCtx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(pitchHz, audioCtx.currentTime);
    gain.gain.setValueAtTime(0.06, audioCtx.currentTime);
    gain.gain.exponentialRampToValueAtTime(0.0001, audioCtx.currentTime + 0.08);
    osc.connect(gain);
    gain.connect(audioCtx.destination);
    osc.start();
    osc.stop(audioCtx.currentTime + 0.085);
  } catch {
    // Ignore audio context errors when autoplay is blocked
  }
}
