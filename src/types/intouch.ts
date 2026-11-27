export type InTouchVoice = 'Kore' | 'Zephyr' | 'Puck';

export type ReminderCategory = 'Medikamente' | 'Trinken' | 'Termin' | 'Wohlfühlen';

export interface InTouchTurn {
  id: string;
  role: 'user' | 'assistant';
  text: string;
  time: string;
}

export interface FamilyStory {
  id: string;
  title: string;
  date: string;
  topic: string;
  summary: string;
  quote: string;
}

export interface InTouchReminder {
  id: string;
  time: string; // HH:MM
  title: string;
  category: ReminderCategory;
  caregiverName: string;
  message: string;
  enabled: boolean;
  lastTriggeredDate?: string; // YYYY-MM-DD
}

export interface ReminderCallLog {
  id: string;
  reminderTitle: string;
  time: string;
  outcome: 'answered' | 'missed';
}

export interface CaregiverSmsAlert {
  id: string;
  recipientName: string;
  recipientPhone: string;
  sentAt: string;
  message: string;
}

export interface InTouchState {
  voice: InTouchVoice;
  caregiverName: string;
  caregiverPhone: string;
  reminders: InTouchReminder[];
  stories: FamilyStory[];
  callLogs: ReminderCallLog[];
  consecutiveMissedCount: number;
  smsAlerts: CaregiverSmsAlert[];
}
