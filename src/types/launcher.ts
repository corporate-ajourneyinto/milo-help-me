export type ScreenId =
  | 'home'
  | 'phone'
  | 'messages'
  | 'photos'
  | 'camera'
  | 'flashlight'
  | 'weather'
  | 'magnifier'
  | 'timer'
  | 'notes'
  | 'radio'
  | 'schedule'
  | 'wellness'
  | 'intouch'
  | 'assistant'
  | 'support'
  | 'emergency'
  | 'settings';

export type TileDisplayMode = 'photo_text' | 'text_only' | 'photo_focus';

export type ThemeMode = 'light' | 'contrast' | 'dark';

export type FontScale = 'large' | 'extra';

export type HomeTileCount = 4 | 6;

export interface Contact {
  id: string;
  name: string;
  relation: string;
  phone: string;
  photoUrl?: string;
  initials: string;
  accentColor: string;
  isEmergencyPrimary?: boolean;
}

export interface ChatMessage {
  id: string;
  sender: 'them' | 'me';
  text: string;
  time: string;
}

export interface Conversation {
  contactId: string;
  unread: number;
  messages: ChatMessage[];
}

export interface AlbumPhoto {
  id: string;
  title: string;
  date: string;
  caption: string;
  imageUrl: string;
}

export type ScheduleCategory = 'Medikamente' | 'Arzttermin' | 'Familie' | 'Alltag';

export interface ScheduleItem {
  id: string;
  time: string;
  title: string;
  detail: string;
  completed: boolean;
  /** Optional YYYY-MM-DD date; omitted means daily recurring */
  date?: string;
  category?: ScheduleCategory;
}

export interface EmergencyPass {
  fullName: string;
  birthYear: string;
  bloodType: string;
  allergies: string;
  medications: string;
  address: string;
}

export interface ApprovedAndroidApp {
  packageName: string;
  label: string;
}

export interface ShoppingItem {
  id: string;
  text: string;
  checked: boolean;
}

export interface VoiceNote {
  id: string;
  text: string;
  createdAt: string;
}

export interface SeniorAlarm {
  id: string;
  time: string; // HH:MM
  label: string;
  enabled: boolean;
}

export interface RadioStation {
  id: string;
  name: string;
  genre: string;
  streamUrl: string;
}

export interface LauncherSettings {
  displayMode: TileDisplayMode;
  theme: ThemeMode;
  fontScale: FontScale;
  tileCount: HomeTileCount;
  speakAloud: boolean;
  confirmBeforeCall: boolean;
  soundFeedback: boolean;
  settingsLockEnabled: boolean;
  settingsPin: string;
  quietHoursEnabled?: boolean;
  quietStartHour?: number;
  quietEndHour?: number;
  approvedApps?: ApprovedAndroidApp[];
  stepGoal?: number;
}

export interface WellnessExercise {
  id: string;
  title: string;
  benefit: string;
  postureLabel: string;
  durationSeconds: number;
  safetyTip: string;
  imageUrl: string;
  steps: string[];
}

export interface WellnessProgress {
  completedExerciseIds: string[];
  waterGlasses: number;
  calmBreaths: number;
  manualStepsToday?: number;
  manualStepsDate?: string;
}
