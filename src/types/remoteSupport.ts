import {
  Contact,
  EmergencyPass,
  LauncherSettings,
  ScheduleItem,
  ScreenId,
  WellnessProgress,
} from './launcher';

export type RemoteRole = 'none' | 'senior' | 'helper';

export type RemoteSessionStatus =
  | 'idle'
  | 'waiting_for_helper'
  | 'approval_needed'
  | 'waiting_for_approval'
  | 'connected'
  | 'ended';

export interface RemotePointer {
  id: string;
  xPercent: number;
  yPercent: number;
  label: string;
  createdAt: number;
}

export interface RemoteHint {
  id: string;
  text: string;
  senderName: string;
  createdAt: number;
}

export interface SharedSeniorSnapshot {
  screen: ScreenId;
  settings: LauncherSettings;
  contacts: Contact[];
  schedule: ScheduleItem[];
  emergencyPass: EmergencyPass;
  wellnessProgress: WellnessProgress;
  unreadMessages: number;
  photosCount: number;
}

export type RemoteControlAction =
  | { type: 'navigate'; screen: ScreenId }
  | { type: 'update_settings'; partial: Partial<LauncherSettings> }
  | { type: 'add_contact'; name: string; relation: string; phone: string }
  | { type: 'remove_contact'; id: string }
  | { type: 'toggle_schedule'; id: string }
  | { type: 'set_water'; count: number }
  | { type: 'find_phone_ring'; enabled: boolean };

export interface WebRtcSignalPayload {
  kind: 'offer' | 'answer' | 'ice' | 'stop';
  sdp?: RTCSessionDescriptionInit;
  candidate?: RTCIceCandidateInit;
}
