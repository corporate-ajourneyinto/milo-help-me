import 'dotenv/config';
import crypto from 'node:crypto';
import fs from 'node:fs';
import http from 'node:http';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import express from 'express';
import { GoogleGenAI, Part, ThinkingLevel, Type } from '@google/genai';
import { WebSocketServer, WebSocket } from 'ws';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const PORT = Number(process.env.PORT || 3000);
const MAX_SESSIONS = 500;
const SESSION_TTL_MS = 30 * 60 * 1000;
const MAX_JOIN_FAILS_PER_MIN = 8;

const ALLOWED_VOICES = new Set(['Kore', 'Puck', 'Zephyr', 'Charon', 'Fenrir']);

function getGeminiClient(): GoogleGenAI | null {
  const apiKey = process.env.GEMINI_API_KEY?.trim();
  if (!apiKey) return null;
  return new GoogleGenAI({
    apiKey,
    httpOptions: {
      headers: {
        'User-Agent': 'aistudio-build',
      },
    },
  });
}

function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

const modelCooldownUntil = new Map<string, number>();

function isQuotaRateLimitError(err: unknown): boolean {
  const text = err instanceof Error ? err.message : String(err);
  return (
    text.includes('429') ||
    text.includes('RESOURCE_EXHAUSTED') ||
    text.includes('quota')
  );
}

function isTransientHighDemandError(err: unknown): boolean {
  const text = err instanceof Error ? err.message : String(err);
  return (
    text.includes('503') ||
    text.includes('UNAVAILABLE') ||
    text.includes('high demand') ||
    text.includes('overloaded') ||
    isQuotaRateLimitError(err)
  );
}

function parseRetryDelayMs(err: unknown): number {
  const text = err instanceof Error ? err.message : String(err);
  const match =
    text.match(/retryDelay["']?\s*[:=]\s*["']?(\d+(?:\.\d+)?)s/i) ||
    text.match(/retry in\s+(\d+(?:\.\d+)?)s/i);
  if (match) {
    const parsedSec = Math.ceil(Number(match[1]));
    if (Number.isFinite(parsedSec) && parsedSec > 0) {
      return Math.min(120_000, Math.max(15_000, parsedSec * 1000));
    }
  }
  return 60_000;
}

function formatFriendlyGeminiError(err: unknown): string {
  const text = err instanceof Error ? err.message : String(err);
  if (isQuotaRateLimitError(err)) {
    return 'Das Minuten-Limit des kostenlosen Sprachdienstes wurde kurz erreicht. Bitte warten Sie einen Moment und tippen Sie dann auf „Nochmal versuchen“ (oder wählen Sie unter Settings > Secrets einen kostenpflichtigen API-Schlüssel für mehr Anfragen).';
  }
  if (isTransientHighDemandError(err)) {
    return 'Der Sprachdienst ist gerade kurz ausgelastet. Bitte tippen Sie in ein paar Sekunden noch einmal auf „Nochmal versuchen“.';
  }
  if (text.includes('API_KEY_INVALID') || text.includes('PERMISSION_DENIED') || text.includes('403')) {
    return 'Der API-Schlüssel wird gerade nicht akzeptiert. Bitte prüfen Sie die Einstellungen unter Settings > Secrets.';
  }
  return 'Die Verbindung zum Gesprächsdienst wurde kurz unterbrochen. Bitte versuchen Sie es noch einmal.';
}

async function generateTextWithFallback(
  ai: GoogleGenAI,
  params: {
    contents: string | { parts: Part[] };
    systemInstruction?: string;
    responseMimeType?: string;
    responseSchema?: Record<string, unknown>;
  }
): Promise<string> {
  const now = Date.now();
  const candidates: { model: string; useLowThinking: boolean }[] = [
    { model: 'gemini-4-hydrogen', useLowThinking: true },
    { model: 'gemini-3.1-flash-lite', useLowThinking: false },
  ];

  // Try models not currently in a 429 rate-limit cooldown first
  const readyCandidates = candidates.filter(
    (c) => (modelCooldownUntil.get(c.model) ?? 0) <= now
  );
  const ordered =
    readyCandidates.length > 0
      ? readyCandidates
      : [...candidates].sort(
          (a, b) =>
            (modelCooldownUntil.get(a.model) ?? 0) -
            (modelCooldownUntil.get(b.model) ?? 0)
        );

  let lastError: unknown;
  for (const candidate of ordered) {
    const maxTries = candidate.model === 'gemini-3.1-flash-lite' ? 2 : 1;
    for (let attempt = 0; attempt < maxTries; attempt += 1) {
      if (attempt > 0) {
        await sleep(600 * attempt);
      }
      try {
        const config: Record<string, unknown> = {};
        if (candidate.useLowThinking) {
          config.thinkingConfig = { thinkingLevel: ThinkingLevel.LOW };
        }
        if (params.systemInstruction) {
          config.systemInstruction = params.systemInstruction;
        }
        if (params.responseMimeType) {
          config.responseMimeType = params.responseMimeType;
        }
        if (params.responseSchema) {
          config.responseSchema = params.responseSchema;
        }

        const response = await ai.models.generateContent({
          model: candidate.model,
          contents: params.contents,
          config,
        });

        const reply = (response.text || '').trim();
        if (reply) {
          return reply;
        }
      } catch (err) {
        lastError = err;
        if (isQuotaRateLimitError(err)) {
          modelCooldownUntil.set(candidate.model, Date.now() + parseRetryDelayMs(err));
          // Immediately fail over to the next available model without retrying this exhausted one
          break;
        }
        if (!isTransientHighDemandError(err)) {
          throw err;
        }
      }
    }
  }

  throw lastError ?? new Error('Keine Antwort vom Sprachdienst erhalten.');
}

const ALLOWED_SCREENS = new Set([
  'home',
  'phone',
  'messages',
  'photos',
  'camera',
  'flashlight',
  'schedule',
  'wellness',
  'intouch',
  'assistant',
  'emergency',
  'settings',
  'support',
]);

const ALLOWED_DISPLAY_MODES = new Set(['photo_text', 'text_only', 'photo_focus']);
const ALLOWED_THEMES = new Set(['light', 'contrast', 'dark']);
const ALLOWED_FONT_SCALES = new Set(['large', 'extra']);

interface SupportSession {
  code: string;
  createdAt: number;
  lastActivityAt: number;
  seniorSocket: WebSocket | null;
  pendingHelperSocket: WebSocket | null;
  pendingHelperName: string;
  helperSocket: WebSocket | null;
  helperName: string;
  allowControl: boolean;
  snapshot: Record<string, unknown> | null;
}

const sessions = new Map<string, SupportSession>();
const socketMeta = new Map<WebSocket, { role: 'senior' | 'helper'; code: string }>();
const failedJoinAttempts = new Map<string, { count: number; resetAt: number }>();

function safeSend(ws: WebSocket | null, payload: Record<string, unknown>): void {
  if (!ws || ws.readyState !== WebSocket.OPEN) return;
  try {
    ws.send(JSON.stringify(payload));
  } catch {
    // Ignore closed socket send errors
  }
}

function generateUniqueCode(): string {
  for (let i = 0; i < 30; i += 1) {
    const code = String(crypto.randomInt(100000, 1000000));
    if (!sessions.has(code)) {
      return code;
    }
  }
  return String(crypto.randomInt(100000, 1000000));
}

function cleanText(value: unknown, maxLen: number): string {
  if (typeof value !== 'string') return '';
  return value.replace(/[\u0000-\u001F\u007F]/g, '').trim().slice(0, maxLen);
}

function sanitizeSettingsPatch(raw: unknown): Record<string, unknown> | null {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return null;
  const input = raw as Record<string, unknown>;
  const out: Record<string, unknown> = {};

  if (typeof input.displayMode === 'string' && ALLOWED_DISPLAY_MODES.has(input.displayMode)) {
    out.displayMode = input.displayMode;
  }
  if (typeof input.theme === 'string' && ALLOWED_THEMES.has(input.theme)) {
    out.theme = input.theme;
  }
  if (typeof input.fontScale === 'string' && ALLOWED_FONT_SCALES.has(input.fontScale)) {
    out.fontScale = input.fontScale;
  }
  if (input.tileCount === 4 || input.tileCount === 6) {
    out.tileCount = input.tileCount;
  }
  if (typeof input.speakAloud === 'boolean') {
    out.speakAloud = input.speakAloud;
  }
  if (typeof input.confirmBeforeCall === 'boolean') {
    out.confirmBeforeCall = input.confirmBeforeCall;
  }
  if (typeof input.soundFeedback === 'boolean') {
    out.soundFeedback = input.soundFeedback;
  }

  return Object.keys(out).length > 0 ? out : null;
}

function sanitizeControlAction(raw: unknown): Record<string, unknown> | null {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return null;
  const action = raw as Record<string, unknown>;

  switch (action.type) {
    case 'navigate': {
      if (typeof action.screen === 'string' && ALLOWED_SCREENS.has(action.screen)) {
        return { type: 'navigate', screen: action.screen };
      }
      return null;
    }
    case 'update_settings': {
      const partial = sanitizeSettingsPatch(action.partial);
      return partial ? { type: 'update_settings', partial } : null;
    }
    case 'add_contact': {
      const name = cleanText(action.name, 60);
      const relation = cleanText(action.relation, 40) || 'Familie';
      const phone = cleanText(action.phone, 32);
      if (!name || !phone) return null;
      return { type: 'add_contact', name, relation, phone };
    }
    case 'remove_contact': {
      const id = cleanText(action.id, 64);
      return id ? { type: 'remove_contact', id } : null;
    }
    case 'toggle_schedule': {
      const id = cleanText(action.id, 64);
      return id ? { type: 'toggle_schedule', id } : null;
    }
    case 'set_water': {
      if (typeof action.count === 'number' && Number.isInteger(action.count) && action.count >= 0 && action.count <= 6) {
        return { type: 'set_water', count: action.count };
      }
      return null;
    }
    default:
      return null;
  }
}

function checkJoinRateLimit(clientIp: string): boolean {
  const now = Date.now();
  const entry = failedJoinAttempts.get(clientIp);
  if (!entry || entry.resetAt <= now) {
    return true;
  }
  return entry.count < MAX_JOIN_FAILS_PER_MIN;
}

function recordFailedJoin(clientIp: string): void {
  const now = Date.now();
  const entry = failedJoinAttempts.get(clientIp);
  if (!entry || entry.resetAt <= now) {
    failedJoinAttempts.set(clientIp, { count: 1, resetAt: now + 60_000 });
  } else {
    entry.count += 1;
  }
}

function cleanupSession(code: string, reason: string): void {
  const session = sessions.get(code);
  if (!session) return;
  sessions.delete(code);

  if (session.seniorSocket) {
    socketMeta.delete(session.seniorSocket);
    safeSend(session.seniorSocket, { type: 'session:ended', reason });
  }
  if (session.helperSocket) {
    socketMeta.delete(session.helperSocket);
    safeSend(session.helperSocket, { type: 'session:ended', reason });
  }
  if (session.pendingHelperSocket) {
    socketMeta.delete(session.pendingHelperSocket);
    safeSend(session.pendingHelperSocket, { type: 'session:ended', reason });
  }
}

function detachSocket(ws: WebSocket): void {
  const meta = socketMeta.get(ws);
  if (!meta) return;
  socketMeta.delete(ws);

  const session = sessions.get(meta.code);
  if (!session) return;

  if (meta.role === 'senior' && session.seniorSocket === ws) {
    session.seniorSocket = null;
    cleanupSession(meta.code, 'Die Fernhilfe wurde auf dem Senioren-Gerät beendet.');
    return;
  }

  if (meta.role === 'helper') {
    if (session.pendingHelperSocket === ws) {
      session.pendingHelperSocket = null;
      session.pendingHelperName = '';
      safeSend(session.seniorSocket, { type: 'session:helper_cancelled' });
    }
    if (session.helperSocket === ws) {
      session.helperSocket = null;
      session.helperName = '';
      session.allowControl = false;
      safeSend(session.seniorSocket, {
        type: 'session:helper_left',
        reason: 'Der Helfer hat die Verbindung beendet.',
      });
    }
  }
}

// Periodically expire idle sessions
setInterval(() => {
  const now = Date.now();
  for (const [code, session] of sessions.entries()) {
    if (now - session.lastActivityAt > SESSION_TTL_MS) {
      cleanupSession(code, 'Die Sitzung ist nach Inaktivität abgelaufen.');
    }
  }
  for (const [ip, info] of failedJoinAttempts.entries()) {
    if (info.resetAt <= now) {
      failedJoinAttempts.delete(ip);
    }
  }
}, 60_000);

async function startServer(): Promise<void> {
  const app = express();
  app.disable('x-powered-by');

  // Allow Capacitor native WebView origins (https://localhost, capacitor://localhost, http://localhost)
  const ALLOWED_ORIGINS = new Set([
    'https://localhost',
    'http://localhost',
    'capacitor://localhost',
    `http://localhost:${PORT}`,
    `http://127.0.0.1:${PORT}`,
  ]);
  app.use((req, res, next) => {
    const origin = req.headers.origin;
    if (origin && ALLOWED_ORIGINS.has(origin)) {
      res.setHeader('Access-Control-Allow-Origin', origin);
      res.setHeader('Vary', 'Origin');
      res.setHeader('Access-Control-Allow-Methods', 'GET, POST, OPTIONS');
      res.setHeader('Access-Control-Allow-Headers', 'Content-Type');
    }
    if (req.method === 'OPTIONS') {
      res.status(204).end();
      return;
    }
    next();
  });

  // Dedicated larger JSON limit only for resized camera photos (max 6 MB)
  const ALLOWED_IMAGE_MIMES = new Set(['image/jpeg', 'image/png', 'image/webp']);
  app.post('/api/milo/analyze-photo', express.json({ limit: '6mb' }), async (req, res) => {
    const ai = getGeminiClient();
    if (!ai) {
      res.status(503).json({
        error: 'Der Gemini API-Schlüssel ist auf dem Server nicht konfiguriert.',
      });
      return;
    }

    const body = (req.body && typeof req.body === 'object' ? req.body : {}) as Record<string, unknown>;
    const seniorName = cleanText(body.seniorName, 60) || 'Hildegard';
    const question =
      cleanText(body.question, 300) ||
      'Lies bitte das Wichtigste von diesem Bild vor und erkläre es in einfachem Deutsch.';
    const mimeType = typeof body.mimeType === 'string' && ALLOWED_IMAGE_MIMES.has(body.mimeType)
      ? body.mimeType
      : 'image/jpeg';
    const imageBase64 = typeof body.imageBase64 === 'string' ? body.imageBase64.trim() : '';

    if (!imageBase64 || imageBase64.length > 5_500_000) {
      res.status(400).json({ error: 'Bitte wählen oder fotografieren Sie ein klares Bild.' });
      return;
    }

    try {
      const jsonText = await generateTextWithFallback(ai, {
        contents: {
          parts: [
            {
              inlineData: {
                mimeType,
                data: imageBase64,
              },
            },
            {
              text:
                `Nutzername: ${seniorName}\n` +
                `Wunsch: ${question}\n\n` +
                'Analysiere das Bild (z. B. Brief, Medikamenten-Packung, Rezept, Rechnung, Gerät oder Text) und erkläre es sehr freundlich, ruhig und gut verständlich auf Deutsch für ältere Menschen. ' +
                'Vermeide Fachbegriffe. Wenn es um Medikamente oder medizinische Hinweise geht, setze isMedicationOrMedical auf true und weise in einem freundlichen Satz darauf hin, bei Fragen zur Einnahme die Ärztin oder Apotheke zu fragen.',
            },
          ],
        },
        responseMimeType: 'application/json',
        responseSchema: {
          type: Type.OBJECT,
          properties: {
            title: {
              type: Type.STRING,
              description: 'Kurze, klare Überschrift, was auf dem Bild zu sehen ist (max. 7 Wörter).',
            },
            summary: {
              type: Type.STRING,
              description: 'Gut verständliche Erklärung in 2 bis 4 ruhigen deutschen Sätzen zum Vorlesen (ohne Aufzählungszeichen).',
            },
            keyPoints: {
              type: Type.ARRAY,
              items: { type: Type.STRING },
              description: 'Bis zu 4 kurze, wichtige Einzelpunkte (z. B. Datum, Absender, Betrag oder Anwendungshinweis).',
            },
            isMedicationOrMedical: {
              type: Type.BOOLEAN,
              description: 'true, wenn das Bild Medikamente, Beipackzettel oder Arztbriefe zeigt.',
            },
          },
        },
      });

      const parsed = JSON.parse(jsonText) as Record<string, unknown>;
      const rawPoints = Array.isArray(parsed.keyPoints) ? parsed.keyPoints : [];
      const keyPoints = rawPoints
        .map((p) => cleanText(p, 160))
        .filter(Boolean)
        .slice(0, 4);

      res.json({
        title: cleanText(parsed.title, 90) || 'Vorlese-Ergebnis',
        summary:
          cleanText(parsed.summary, 900) ||
          'Ich konnte den Text auf dem Bild leider nicht vollständig erkennen. Bitte fotografieren Sie es bei gutem Licht noch einmal etwas näher.',
        keyPoints,
        isMedicationOrMedical: Boolean(parsed.isMedicationOrMedical),
      });
    } catch (err) {
      const statusCode = isQuotaRateLimitError(err)
        ? 429
        : isTransientHighDemandError(err)
          ? 503
          : 500;
      res.status(statusCode).json({ error: formatFriendlyGeminiError(err) });
    }
  });

  app.use(express.json({ limit: '32kb' }));

  app.get('/api/health', (_req, res) => {
    res.json({ ok: true });
  });

  app.post('/api/intouch/chat', async (req, res) => {
    const ai = getGeminiClient();
    if (!ai) {
      res.status(503).json({
        error: 'Der Gemini API-Schlüssel ist auf dem Server nicht konfiguriert.',
      });
      return;
    }

    const body = (req.body && typeof req.body === 'object' ? req.body : {}) as Record<string, unknown>;
    const seniorName = cleanText(body.seniorName, 60) || 'Hildegard';
    const topic = cleanText(body.topic, 80) || 'Tägliches Gespräch';
    const message = cleanText(body.message, 600);
    const rawHistory = Array.isArray(body.history) ? body.history.slice(-12) : [];

    const historyLines = rawHistory
      .map((entry) => {
        if (!entry || typeof entry !== 'object') return '';
        const item = entry as Record<string, unknown>;
        const role = item.role === 'assistant' ? 'Memory' : seniorName;
        const text = cleanText(item.text, 400);
        return text ? `${role}: ${text}` : '';
      })
      .filter(Boolean)
      .join('\n');

    const promptText = message
      ? `Bisheriges Telefongespräch:\n${historyLines || '(Gespräch beginnt gerade)'}\n\n${seniorName} sagt gerade: "${message}"\n\nAntworte warmherzig als Memory.`
      : `Beginne ein herzliches tägliches Telefongespräch mit ${seniorName} zum Thema "${topic}". Begrüße ${seniorName} freundlich und stelle eine einzige, angenehme offene Frage.`;

    try {
      const reply = await generateTextWithFallback(ai, {
        contents: promptText,
        systemInstruction:
          'Du bist Memory, eine warmherzige, geduldige und respektvolle telefonische Gesprächsbegleitung für ältere Menschen auf Deutsch. ' +
          'Sprich natürlich, herzlich, klar und unaufgeregt (duze oder sieze konsistent freundlich per Sie, z. B. "Hallo Frau Müller" oder "Liebe Hildegard", passend zum Vornamen). ' +
          'Antworte immer kurz und gut hörbar in 2 bis 3 klaren Sätzen, ohne Aufzählungszeichen, ohne Emojis und ohne Fachbegriffe. ' +
          'Halte den Geist sanft aktiv, zeige echte Freude an Erinnerungen, Rezepten, Musik, Familie oder dem Alltag, und stelle am Ende genau eine liebevolle, leicht zu beantwortende Anschlussfrage.',
      });
      res.json({ reply });
    } catch (err) {
      const statusCode = isQuotaRateLimitError(err)
        ? 429
        : isTransientHighDemandError(err)
          ? 503
          : 500;
      res.status(statusCode).json({ error: formatFriendlyGeminiError(err) });
    }
  });

  app.post('/api/intouch/tts', async (req, res) => {
    const apiKey = process.env.GEMINI_API_KEY;
    if (!apiKey || apiKey === 'MY_GEMINI_API_KEY') {
      res.status(503).json({
        error: 'Der Gemini API-Schlüssel ist auf dem Server nicht konfiguriert.',
      });
      return;
    }
    // Gemini TTS speechConfig requires the v1beta endpoint in @google/genai v3
    const ai = new GoogleGenAI({ apiKey, apiVersion: 'v1beta' });

    const body = (req.body && typeof req.body === 'object' ? req.body : {}) as Record<string, unknown>;
    const text = cleanText(body.text, 600);
    const requestedVoice = typeof body.voiceName === 'string' && ALLOWED_VOICES.has(body.voiceName)
      ? body.voiceName
      : 'Kore';
    const style =
      cleanText(body.style, 120) ||
      'Warm, gentle, clear, unhurried, reassuring German voice speaking to a senior on the phone';

    if (!text) {
      res.status(400).json({ error: 'Kein Text zum Vorlesen angegeben.' });
      return;
    }

    const ttsModels = ['gemini-2.5-flash-preview-tts', 'gemini-2.5-pro-preview-tts'];
    const voiceStyleHints: Record<string, string> = {
      Kore: 'Sprich warm, ruhig, tiefenentspannt und vertraut auf Deutsch',
      Zephyr: 'Sprich sanft, hell, freundlich und besonders deutlich auf Deutsch',
      Puck: 'Sprich herzlich, lebendig und mit angenehmer tiefer Stimme auf Deutsch',
    };
    const promptPrefix = voiceStyleHints[requestedVoice] || voiceStyleHints.Kore;

    const wrapPcm16AsWav = (pcmBytes: Buffer, sampleRate = 24000, channels = 1): Buffer => {
      const header = Buffer.alloc(44);
      const byteRate = sampleRate * channels * 2;
      const blockAlign = channels * 2;
      header.write('RIFF', 0);
      header.writeUInt32LE(36 + pcmBytes.length, 4);
      header.write('WAVE', 8);
      header.write('fmt ', 12);
      header.writeUInt32LE(16, 16); // PCM chunk size
      header.writeUInt16LE(1, 20);  // PCM format
      header.writeUInt16LE(channels, 22);
      header.writeUInt32LE(sampleRate, 24);
      header.writeUInt32LE(byteRate, 28);
      header.writeUInt16LE(blockAlign, 32);
      header.writeUInt16LE(16, 34); // bits per sample
      header.write('data', 36);
      header.writeUInt32LE(pcmBytes.length, 40);
      return Buffer.concat([header, pcmBytes]);
    };

    let lastErr: unknown;
    for (const ttsModel of ttsModels) {
      if ((modelCooldownUntil.get(ttsModel) ?? 0) > Date.now()) {
        continue;
      }
      try {
        const response = await ai.models.generateContent({
          model: ttsModel,
          contents: `${promptPrefix}: ${text}`,
          config: {
            responseModalities: ['AUDIO'],
            speechConfig: {
              voiceConfig: {
                prebuiltVoiceConfig: { voiceName: requestedVoice },
              },
            },
          },
        });

        const inlineData = response.candidates?.[0]?.content?.parts?.[0]?.inlineData;
        const base64Audio = inlineData?.data;
        const returnedMime = inlineData?.mimeType || '';
        if (base64Audio) {
          const rawBuf = Buffer.from(base64Audio, 'base64');
          const isAlreadyWav =
            returnedMime.includes('wav') ||
            (rawBuf.length >= 4 && rawBuf.subarray(0, 4).toString('ascii') === 'RIFF');
          let wavBase64 = base64Audio;
          if (!isAlreadyWav) {
            const rateMatch = returnedMime.match(/rate=(\d+)/i);
            const sampleRate = rateMatch ? Number(rateMatch[1]) || 24000 : 24000;
            wavBase64 = wrapPcm16AsWav(rawBuf, sampleRate, 1).toString('base64');
          }
          res.json({ audioBase64: wavBase64, mimeType: 'audio/wav', voiceName: requestedVoice });
          return;
        }
      } catch (err) {
        lastErr = err;
        if (isQuotaRateLimitError(err)) {
          modelCooldownUntil.set(ttsModel, Date.now() + parseRetryDelayMs(err));
          continue;
        }
        if (isTransientHighDemandError(err)) {
          continue;
        }
      }
    }

    const statusCode = isQuotaRateLimitError(lastErr)
      ? 429
      : isTransientHighDemandError(lastErr)
        ? 503
        : 500;
    res.status(statusCode).json({ error: formatFriendlyGeminiError(lastErr) });
  });

  app.post('/api/intouch/preserve-story', async (req, res) => {
    const ai = getGeminiClient();
    if (!ai) {
      res.status(503).json({
        error: 'Der Gemini API-Schlüssel ist auf dem Server nicht konfiguriert.',
      });
      return;
    }

    const body = (req.body && typeof req.body === 'object' ? req.body : {}) as Record<string, unknown>;
    const seniorName = cleanText(body.seniorName, 60) || 'Hildegard';
    const rawTranscript = Array.isArray(body.transcript) ? body.transcript.slice(-20) : [];

    const lines = rawTranscript
      .map((entry) => {
        if (!entry || typeof entry !== 'object') return '';
        const item = entry as Record<string, unknown>;
        const speaker = item.role === 'assistant' ? 'Memory' : seniorName;
        const text = cleanText(item.text, 500);
        return text ? `${speaker}: ${text}` : '';
      })
      .filter(Boolean)
      .join('\n');

    if (!lines) {
      res.status(400).json({ error: 'Es liegt noch kein Gespräch zum Speichern vor.' });
      return;
    }

    try {
      const jsonText = await generateTextWithFallback(ai, {
        contents: `Erstelle aus diesem herzlichen Gespräch mit ${seniorName} eine liebevolle, bewahrenswerte Familiengeschichte auf Deutsch für die Angehörigen:\n\n${lines}`,
        responseMimeType: 'application/json',
        responseSchema: {
          type: Type.OBJECT,
          properties: {
            title: {
              type: Type.STRING,
              description: 'Kurzer, warmer Buchtitel für diese Erinnerung (max. 7 Wörter).',
            },
            topic: {
              type: Type.STRING,
              description: 'Thema der Erinnerung in 1 bis 2 Wörtern (z. B. Kindheit, Familie, Küche, Reisen).',
            },
            summary: {
              type: Type.STRING,
              description: 'Herzliche Zusammenfassung der erzählten Erinnerung in 2 bis 3 Sätzen.',
            },
            quote: {
              type: Type.STRING,
              description: 'Ein schöner, typischer Satz oder Gedanke aus dem Gespräch.',
            },
          },
        },
      });

      const parsed = JSON.parse(jsonText) as Record<string, unknown>;
      res.json({
        title: cleanText(parsed.title, 80) || 'Schöne Erinnerung aus dem Gespräch',
        topic: cleanText(parsed.topic, 40) || 'Lebensgeschichte',
        summary: cleanText(parsed.summary, 420) || 'Ein herzliches Gespräch voller schöner Gedanken.',
        quote: cleanText(parsed.quote, 220) || '',
      });
    } catch (err) {
      const statusCode = isQuotaRateLimitError(err)
        ? 429
        : isTransientHighDemandError(err)
          ? 503
          : 500;
      res.status(statusCode).json({ error: formatFriendlyGeminiError(err) });
    }
  });

  const ALLOWED_ASSIST_ACTIONS = new Set([
    'none',
    'navigate',
    'call_contact',
    'font_extra',
    'enable_speech',
  ]);
  const ALLOWED_SAFETY_LEVELS = new Set(['normal', 'caution', 'warning']);

  app.post('/api/milo/assist', async (req, res) => {
    const ai = getGeminiClient();
    if (!ai) {
      res.status(503).json({
        error: 'Der Gemini API-Schlüssel ist auf dem Server nicht konfiguriert.',
      });
      return;
    }

    const body = (req.body && typeof req.body === 'object' ? req.body : {}) as Record<string, unknown>;
    const seniorName = cleanText(body.seniorName, 60) || 'Hildegard';
    const question = cleanText(body.question, 700);
    const mode = cleanText(body.mode, 30) || 'general';
    const ctx = (body.context && typeof body.context === 'object' ? body.context : {}) as Record<string, unknown>;

    if (!question) {
      res.status(400).json({ error: 'Bitte stellen Sie eine Frage oder tippen Sie auf einen Hilfeknopf.' });
      return;
    }

    const contactsList = Array.isArray(ctx.contacts)
      ? ctx.contacts
          .slice(0, 10)
          .map((c) => {
            if (!c || typeof c !== 'object') return '';
            const item = c as Record<string, unknown>;
            return `${cleanText(item.id, 40)}: ${cleanText(item.name, 40)} (${cleanText(item.relation, 30)})`;
          })
          .filter(Boolean)
          .join(', ')
      : '';

    const scheduleList = Array.isArray(ctx.todaySchedule)
      ? ctx.todaySchedule
          .slice(0, 12)
          .map((s) => {
            if (!s || typeof s !== 'object') return '';
            const item = s as Record<string, unknown>;
            return `${cleanText(item.time, 10)} Uhr ${cleanText(item.title, 60)} (${item.completed ? 'erledigt' : 'offen'})`;
          })
          .filter(Boolean)
          .join('; ')
      : '';

    const inTouchList = Array.isArray(ctx.inTouchReminders)
      ? ctx.inTouchReminders
          .slice(0, 8)
          .map((r) => {
            if (!r || typeof r !== 'object') return '';
            const item = r as Record<string, unknown>;
            return `${cleanText(item.time, 10)} Uhr ${cleanText(item.title, 60)}`;
          })
          .filter(Boolean)
          .join('; ')
      : '';

    const waterGlasses = typeof ctx.waterGlasses === 'number' ? ctx.waterGlasses : 0;
    const completedExercises = typeof ctx.completedExercises === 'number' ? ctx.completedExercises : 0;
    const totalExercises = typeof ctx.totalExercises === 'number' ? ctx.totalExercises : 4;
    const fontScale = cleanText(ctx.fontScale, 20) || 'large';
    const speakAloud = Boolean(ctx.speakAloud);

    const rawHistory = Array.isArray(body.history) ? body.history.slice(-6) : [];
    const historyText = rawHistory
      .map((entry) => {
        if (!entry || typeof entry !== 'object') return '';
        const item = entry as Record<string, unknown>;
        const role = item.role === 'assistant' ? 'Milo' : seniorName;
        const text = cleanText(item.text, 300);
        return text ? `${role}: ${text}` : '';
      })
      .filter(Boolean)
      .join('\n');

    const promptText =
      `Nutzer: ${seniorName}\n` +
      `Hilfe-Modus: ${mode}\n` +
      `Kontakte (ID: Name): ${contactsList || 'keine'}\n` +
      `Heutige Termine: ${scheduleList || 'keine'}\n` +
      `Heutige Memory-Anrufe: ${inTouchList || 'keine'}\n` +
      `Wasser heute: ${waterGlasses} von 6 Gläsern | Übungen heute: ${completedExercises} von ${totalExercises}\n` +
      `Aktuelle Schriftgröße: ${fontScale} | Vorlesen aktiv: ${speakAloud ? 'Ja' : 'Nein'}\n` +
      (historyText ? `\nBisheriger Verlauf:\n${historyText}\n` : '') +
      `\nFrage von ${seniorName}: "${question}"`;

    try {
      const jsonText = await generateTextWithFallback(ai, {
        contents: promptText,
        systemInstruction:
          'Du bist Milo, ein besonders geduldiger, warmherziger und sicherheitsbewusster KI-Alltagshelfer für ältere Menschen in der Android-App „Milo Help.me“ auf Deutsch. ' +
          'Antworte immer ruhig, klar, respektvoll per Sie und sehr leicht verständlich in 2 bis 4 kurzen Sätzen – ohne Emojis, ohne Markdown-Sternchen, ohne Fachbegriffe. ' +
          'Wenn der Modus "scam_check" ist oder die Frage nach einer verdächtigen SMS, WhatsApp, E-Mail oder einem Enkeltrick-Anruf klingt (z. B. "neue Nummer", Geldüberweisung, Paket-Link, Bank-PIN, Polizei-Forderung): ' +
          'Setze safetyLevel auf "warning" (bei deutlichem Betrugsverdacht) oder "caution" (wenn Vorsicht ratsam ist), beruhige den Nutzer, rate klar davon ab auf Links zu tippen oder Geld zu senden, und schlage als Direktaktion vor, die Familie anzurufen (call_contact mit ID des ersten Familienkontakts oder navigate zu "phone"). ' +
          'Wenn der Nutzer die App bedienen oder eine Funktion öffnen möchte (z. B. jemanden anrufen, Kalender/Termine sehen, Fotos ansehen, Übungen/Wasser, Fernhilfe, Notruf, Schrift größer machen, Vorlesen einschalten), wähle genau eine passende suggestedAction: ' +
          '- type "call_contact" + target = Kontakt-ID (nur aus der Kontaktliste!) ' +
          '- type "navigate" + target = einer der Screens: phone, messages, photos, camera, flashlight, schedule, wellness, intouch, support, emergency ' +
          '- type "font_extra" (um die Schrift auf Sehr groß zu stellen) ' +
          '- type "enable_speech" (um das Laut-Vorlesen einzuschalten) ' +
          '- sonst type "none". ' +
          'Gib niemals medizinische Diagnosen; verweise bei Beschwerden freundlich an die Ärztin oder bei Notfällen an 112.',
        responseMimeType: 'application/json',
        responseSchema: {
          type: Type.OBJECT,
          properties: {
            answer: {
              type: Type.STRING,
              description: 'Herzliche, klare Antwort in 2 bis 4 deutschen Sätzen ohne Aufzählungszeichen.',
            },
            safetyLevel: {
              type: Type.STRING,
              description: 'Einer der Werte: normal, caution, warning.',
            },
            actionType: {
              type: Type.STRING,
              description: 'Einer der Werte: none, navigate, call_contact, font_extra, enable_speech.',
            },
            actionLabel: {
              type: Type.STRING,
              description: 'Kurzer, klarer Text für die große 1-Tippen-Taste (z. B. "Anna jetzt anrufen" oder "Kalender öffnen"). Leer wenn actionType="none".',
            },
            actionTarget: {
              type: Type.STRING,
              description: 'Screen-ID (z. B. schedule, wellness, photos, support, phone) oder Kontakt-ID aus der Kontaktliste.',
            },
          },
        },
      });

      const parsed = JSON.parse(jsonText) as Record<string, unknown>;
      const answer =
        cleanText(parsed.answer, 950) ||
        'Ich helfe Ihnen sehr gern weiter. Bitte stellen Sie Ihre Frage noch einmal kurz.';
      const rawSafety = cleanText(parsed.safetyLevel, 20);
      const safetyLevel = ALLOWED_SAFETY_LEVELS.has(rawSafety) ? rawSafety : 'normal';
      const rawActionType = cleanText(parsed.actionType, 30);
      const actionType = ALLOWED_ASSIST_ACTIONS.has(rawActionType) ? rawActionType : 'none';
      const actionLabel = cleanText(parsed.actionLabel, 60);
      const rawTarget = cleanText(parsed.actionTarget, 60);

      let suggestedAction: { type: string; label: string; target?: string } | undefined;
      if (actionType === 'navigate' && ALLOWED_SCREENS.has(rawTarget) && rawTarget !== 'settings') {
        suggestedAction = {
          type: 'navigate',
          label: actionLabel || 'Bereich öffnen',
          target: rawTarget,
        };
      } else if (actionType === 'call_contact' && rawTarget) {
        suggestedAction = {
          type: 'call_contact',
          label: actionLabel || 'Jetzt anrufen',
          target: rawTarget,
        };
      } else if (actionType === 'font_extra') {
        suggestedAction = {
          type: 'font_extra',
          label: actionLabel || 'Schrift auf „Sehr groß“ stellen',
        };
      } else if (actionType === 'enable_speech') {
        suggestedAction = {
          type: 'enable_speech',
          label: actionLabel || 'Vorlesen einschalten',
        };
      }

      res.json({
        answer,
        safetyLevel,
        ...(suggestedAction ? { suggestedAction } : {}),
      });
    } catch (err) {
      const statusCode = isQuotaRateLimitError(err)
        ? 429
        : isTransientHighDemandError(err)
          ? 503
          : 500;
      res.status(statusCode).json({ error: formatFriendlyGeminiError(err) });
    }
  });

  const server = http.createServer(app);
  const wss = new WebSocketServer({
    server,
    path: '/ws/remote',
    maxPayload: 64 * 1024,
  });

  wss.on('connection', (ws, req) => {
    const clientIp =
      (typeof req.headers['x-forwarded-for'] === 'string'
        ? req.headers['x-forwarded-for'].split(',')[0].trim()
        : req.socket.remoteAddress) || 'unknown';

    ws.on('message', (rawData) => {
      let msg: Record<string, unknown>;
      try {
        const parsed = JSON.parse(rawData.toString('utf8'));
        if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) return;
        msg = parsed as Record<string, unknown>;
      } catch {
        safeSend(ws, { type: 'session:error', message: 'Ungültige Nachricht.' });
        return;
      }

      const type = typeof msg.type === 'string' ? msg.type : '';

      if (type === 'senior:create') {
        detachSocket(ws);
        if (sessions.size >= MAX_SESSIONS) {
          safeSend(ws, {
            type: 'session:error',
            message: 'Derzeit sind zu viele Sitzungen aktiv. Bitte kurz warten.',
          });
          return;
        }
        const code = generateUniqueCode();
        const snapshot =
          msg.snapshot && typeof msg.snapshot === 'object' && !Array.isArray(msg.snapshot)
            ? (msg.snapshot as Record<string, unknown>)
            : null;
        const now = Date.now();
        sessions.set(code, {
          code,
          createdAt: now,
          lastActivityAt: now,
          seniorSocket: ws,
          pendingHelperSocket: null,
          pendingHelperName: '',
          helperSocket: null,
          helperName: '',
          allowControl: false,
          snapshot,
        });
        socketMeta.set(ws, { role: 'senior', code });
        safeSend(ws, { type: 'senior:created', code });
        return;
      }

      if (type === 'helper:join') {
        if (!checkJoinRateLimit(clientIp)) {
          safeSend(ws, {
            type: 'session:error',
            message: 'Zu viele ungültige Code-Versuche. Bitte warten Sie eine Minute.',
          });
          return;
        }

        const rawCode = cleanText(msg.code, 12).replace(/\s+/g, '');
        const helperName = cleanText(msg.helperName, 40) || 'Angehörige';

        if (!/^\d{6}$/.test(rawCode)) {
          recordFailedJoin(clientIp);
          safeSend(ws, {
            type: 'session:error',
            message: 'Bitte geben Sie den 6-stelligen Hilfe-Code ein.',
          });
          return;
        }

        const session = sessions.get(rawCode);
        if (!session || !session.seniorSocket) {
          recordFailedJoin(clientIp);
          safeSend(ws, {
            type: 'session:error',
            message: 'Dieser Hilfe-Code wurde nicht gefunden oder ist abgelaufen.',
          });
          return;
        }

        if (session.helperSocket || session.pendingHelperSocket) {
          safeSend(ws, {
            type: 'session:error',
            message: 'Für diesen Code ist bereits jemand verbunden.',
          });
          return;
        }

        detachSocket(ws);
        session.pendingHelperSocket = ws;
        session.pendingHelperName = helperName;
        session.lastActivityAt = Date.now();
        socketMeta.set(ws, { role: 'helper', code: rawCode });

        safeSend(ws, {
          type: 'helper:waiting_approval',
          code: rawCode,
        });
        safeSend(session.seniorSocket, {
          type: 'senior:helper_request',
          helperName,
        });
        return;
      }

      const meta = socketMeta.get(ws);
      if (!meta) return;
      const session = sessions.get(meta.code);
      if (!session) return;
      session.lastActivityAt = Date.now();

      if (meta.role === 'senior' && session.seniorSocket === ws) {
        if (type === 'senior:approve_helper') {
          if (!session.pendingHelperSocket) return;
          const approved = Boolean(msg.approved);
          const helperWs = session.pendingHelperSocket;
          const helperName = session.pendingHelperName;
          session.pendingHelperSocket = null;
          session.pendingHelperName = '';

          if (!approved) {
            socketMeta.delete(helperWs);
            safeSend(helperWs, {
              type: 'helper:rejected',
              message: 'Die Anfrage wurde auf dem Senioren-Gerät abgelehnt.',
            });
            safeSend(ws, { type: 'senior:helper_rejected_ack' });
            return;
          }

          session.helperSocket = helperWs;
          session.helperName = helperName;
          session.allowControl = false;

          safeSend(ws, {
            type: 'session:connected',
            helperName,
            allowControl: session.allowControl,
          });
          safeSend(helperWs, {
            type: 'session:connected',
            code: session.code,
            helperName,
            allowControl: session.allowControl,
            snapshot: session.snapshot,
          });
          return;
        }

        if (type === 'senior:state_sync') {
          if (msg.snapshot && typeof msg.snapshot === 'object' && !Array.isArray(msg.snapshot)) {
            session.snapshot = msg.snapshot as Record<string, unknown>;
            safeSend(session.helperSocket, {
              type: 'helper:state_sync',
              snapshot: session.snapshot,
            });
          }
          return;
        }

        if (type === 'senior:set_control') {
          session.allowControl = Boolean(msg.allowControl);
          safeSend(session.seniorSocket, {
            type: 'session:control_updated',
            allowControl: session.allowControl,
          });
          safeSend(session.helperSocket, {
            type: 'session:control_updated',
            allowControl: session.allowControl,
          });
          return;
        }

        if (type === 'webrtc:signal') {
          if (session.helperSocket && msg.payload && typeof msg.payload === 'object' && !Array.isArray(msg.payload)) {
            const payload = msg.payload as Record<string, unknown>;
            if (payload.kind === 'offer' || payload.kind === 'answer' || payload.kind === 'ice' || payload.kind === 'stop') {
              safeSend(session.helperSocket, {
                type: 'webrtc:signal',
                payload: {
                  kind: payload.kind,
                  ...(payload.sdp && typeof payload.sdp === 'object' ? { sdp: payload.sdp } : {}),
                  ...(payload.candidate && typeof payload.candidate === 'object' ? { candidate: payload.candidate } : {}),
                },
              });
            }
          }
          return;
        }

        if (type === 'session:end') {
          cleanupSession(meta.code, 'Die Fernhilfe wurde beendet.');
          return;
        }
      }

      if (meta.role === 'helper' && session.helperSocket === ws) {
        if (type === 'helper:pointer') {
          const x = typeof msg.xPercent === 'number' ? Math.max(0, Math.min(100, msg.xPercent)) : 50;
          const y = typeof msg.yPercent === 'number' ? Math.max(0, Math.min(100, msg.yPercent)) : 50;
          const label = cleanText(msg.label, 60) || 'Hier tippen';
          const pointer = {
            id: crypto.randomUUID(),
            xPercent: Math.round(x * 10) / 10,
            yPercent: Math.round(y * 10) / 10,
            label,
            createdAt: Date.now(),
          };
          safeSend(session.seniorSocket, { type: 'senior:pointer', pointer });
          safeSend(session.helperSocket, { type: 'helper:pointer_ack', pointer });
          return;
        }

        if (type === 'helper:hint') {
          const text = cleanText(msg.text, 160);
          if (!text) return;
          const hint = {
            id: crypto.randomUUID(),
            text,
            senderName: session.helperName || 'Helfer',
            createdAt: Date.now(),
          };
          safeSend(session.seniorSocket, { type: 'senior:hint', hint });
          safeSend(session.helperSocket, { type: 'helper:hint_ack', hint });
          return;
        }

        if (type === 'helper:control') {
          if (!session.allowControl) {
            safeSend(ws, {
              type: 'session:error',
              message: 'Fernsteuerung ist aktuell nicht freigegeben. Der Senior kann sie oben erlauben.',
            });
            return;
          }
          const action = sanitizeControlAction(msg.action);
          if (!action) return;
          safeSend(session.seniorSocket, { type: 'senior:control', action });
          return;
        }

        if (type === 'webrtc:signal') {
          if (session.seniorSocket && msg.payload && typeof msg.payload === 'object' && !Array.isArray(msg.payload)) {
            const payload = msg.payload as Record<string, unknown>;
            if (payload.kind === 'offer' || payload.kind === 'answer' || payload.kind === 'ice' || payload.kind === 'stop') {
              safeSend(session.seniorSocket, {
                type: 'webrtc:signal',
                payload: {
                  kind: payload.kind,
                  ...(payload.sdp && typeof payload.sdp === 'object' ? { sdp: payload.sdp } : {}),
                  ...(payload.candidate && typeof payload.candidate === 'object' ? { candidate: payload.candidate } : {}),
                },
              });
            }
          }
          return;
        }

        if (type === 'session:end') {
          detachSocket(ws);
          return;
        }
      }
    });

    ws.on('close', () => {
      detachSocket(ws);
    });

    ws.on('error', () => {
      detachSocket(ws);
    });
  });

  const isProd = process.env.NODE_ENV === 'production';
  const distDir = path.resolve(__dirname, 'dist');

  if (!isProd) {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else if (fs.existsSync(distDir)) {
    app.use(express.static(distDir));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distDir, 'index.html'));
    });
  }

  server.listen(PORT, '0.0.0.0', () => {
    console.log(`Milo Help.me server running on http://0.0.0.0:${PORT}`);
  });
}

void startServer();
