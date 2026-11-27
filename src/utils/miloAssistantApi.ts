import { Contact, FontScale, ScheduleItem } from '../types/launcher';
import { InTouchReminder } from '../types/intouch';
import { getApiUrl } from './apiBase';

export type MiloAssistMode = 'general' | 'scam_check' | 'daily_summary' | 'phone_help';

export interface MiloSuggestedAction {
  type: 'navigate' | 'call_contact' | 'font_extra' | 'enable_speech';
  label: string;
  target?: string;
}

export interface MiloAssistResponse {
  answer: string;
  safetyLevel: 'normal' | 'caution' | 'warning';
  suggestedAction?: MiloSuggestedAction;
}

export interface MiloPhotoAnalysisResponse {
  title: string;
  summary: string;
  keyPoints: string[];
  isMedicationOrMedical: boolean;
}

export async function requestMiloAssist(params: {
  seniorName: string;
  question: string;
  mode: MiloAssistMode;
  history: { role: 'user' | 'assistant'; text: string }[];
  context: {
    contacts: Contact[];
    todaySchedule: ScheduleItem[];
    inTouchReminders: InTouchReminder[];
    waterGlasses: number;
    completedExercises: number;
    totalExercises: number;
    fontScale: FontScale;
    speakAloud: boolean;
  };
}): Promise<MiloAssistResponse> {
  const response = await fetch(getApiUrl('/api/milo/assist'), {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      seniorName: params.seniorName,
      question: params.question,
      mode: params.mode,
      history: params.history,
      context: {
        contacts: params.context.contacts.map((c) => ({
          id: c.id,
          name: c.name,
          relation: c.relation,
        })),
        todaySchedule: params.context.todaySchedule.map((s) => ({
          time: s.time,
          title: s.title,
          completed: s.completed,
        })),
        inTouchReminders: params.context.inTouchReminders
          .filter((r) => r.enabled)
          .map((r) => ({ time: r.time, title: r.title })),
        waterGlasses: params.context.waterGlasses,
        completedExercises: params.context.completedExercises,
        totalExercises: params.context.totalExercises,
        fontScale: params.context.fontScale,
        speakAloud: params.context.speakAloud,
      },
    }),
  });

  const data = (await response.json()) as Partial<MiloAssistResponse> & { error?: string };
  if (!response.ok || !data.answer) {
    throw new Error(data.error || 'Milo KI-Helfer konnte gerade nicht antworten.');
  }

  return {
    answer: data.answer,
    safetyLevel: data.safetyLevel || 'normal',
    suggestedAction: data.suggestedAction,
  };
}

export async function requestMiloPhotoAnalysis(params: {
  seniorName: string;
  imageBase64: string;
  mimeType: string;
  question?: string;
}): Promise<MiloPhotoAnalysisResponse> {
  const response = await fetch(getApiUrl('/api/milo/analyze-photo'), {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(params),
  });

  const data = (await response.json()) as Partial<MiloPhotoAnalysisResponse> & { error?: string };
  if (!response.ok || !data.summary) {
    throw new Error(data.error || 'Das Bild konnte gerade nicht vorgelesen werden.');
  }

  return {
    title: data.title || 'Vorlese-Ergebnis',
    summary: data.summary,
    keyPoints: Array.isArray(data.keyPoints) ? data.keyPoints : [],
    isMedicationOrMedical: Boolean(data.isMedicationOrMedical),
  };
}

export function resizeImageFileToBase64(file: File, maxDimension = 1280): Promise<{ base64: string; mimeType: string; previewUrl: string }> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onerror = () => reject(new Error('Bild konnte nicht gelesen werden.'));
    reader.onload = () => {
      const img = new Image();
      img.onerror = () => reject(new Error('Ungültiges Bildformat.'));
      img.onload = () => {
        const scale = Math.min(1, maxDimension / Math.max(img.width, img.height));
        const width = Math.max(1, Math.round(img.width * scale));
        const height = Math.max(1, Math.round(img.height * scale));
        const canvas = document.createElement('canvas');
        canvas.width = width;
        canvas.height = height;
        const ctx = canvas.getContext('2d');
        if (!ctx) {
          reject(new Error('Bildverarbeitung nicht verfügbar.'));
          return;
        }
        ctx.drawImage(img, 0, 0, width, height);
        const dataUrl = canvas.toDataURL('image/jpeg', 0.82);
        const base64 = dataUrl.split(',')[1] || '';
        resolve({ base64, mimeType: 'image/jpeg', previewUrl: dataUrl });
      };
      img.src = String(reader.result || '');
    };
    reader.readAsDataURL(file);
  });
}
