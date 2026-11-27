import { useState } from 'react';
import {
  Loader2,
  Moon,
  Plus,
  Radio,
  Square,
  Volume1,
  Volume2,
} from 'lucide-react';
import { LauncherSettings, RadioStation } from '../types/launcher';
import { getTextScale, getThemeTokens } from '../utils/themeClasses';
import { adjustDeviceVolume } from '../utils/nativeDevice';

export const DEFAULT_RADIO_STATIONS: RadioStation[] = [
  {
    id: 'dlf',
    name: 'Deutschlandfunk',
    genre: 'Nachrichten & Kultur',
    streamUrl: 'https://st01.sslstream.dlf.de/dlf/01/128/mp3/stream.mp3',
  },
  {
    id: 'dlf-kultur',
    name: 'Deutschlandfunk Kultur',
    genre: 'Hörspiele, Musik & Kultur',
    streamUrl: 'https://st02.sslstream.dlf.de/dlf/02/128/mp3/stream.mp3',
  },
  {
    id: 'br-klassik',
    name: 'BR-KLASSIK',
    genre: 'Klassische Musik',
    streamUrl: 'https://dispatcher.rndfnk.com/br/brklassik/live/mp3/mid',
  },
  {
    id: 'bayern1',
    name: 'Bayern 1',
    genre: 'Oldies & Melodien',
    streamUrl: 'https://dispatcher.rndfnk.com/br/br1/obb/mp3/mid',
  },
  {
    id: 'wdr4',
    name: 'WDR 4',
    genre: 'Lieblingshits & Schlager',
    streamUrl: 'https://wdr-wdr4-live.icecastssl.wdr.de/wdr/wdr4/live/mp3/128/stream.mp3',
  },
  {
    id: 'ndr1',
    name: 'NDR 1 Niedersachsen',
    genre: 'Heimat & Melodie',
    streamUrl: 'https://icecast.ndr.de/ndr/ndr1niedersachsen/hannover/mp3/128/stream.mp3',
  },
];

interface RadioScreenProps {
  settings: LauncherSettings;
  stations: RadioStation[];
  activeStationId: string | null;
  radioLoading: boolean;
  radioError: string;
  sleepMinutesLeft: number | null;
  onPlayStation: (station: RadioStation) => void;
  onStopRadio: () => void;
  onSetSleepTimer: (minutes: number | null) => void;
  onAddStation: (name: string, genre: string, streamUrl: string) => void;
  onPlayFeedback: (spoken?: string) => void;
}

export function RadioScreen({
  settings,
  stations,
  activeStationId,
  radioLoading,
  radioError,
  sleepMinutesLeft,
  onPlayStation,
  onStopRadio,
  onSetSleepTimer,
  onAddStation,
  onPlayFeedback,
}: RadioScreenProps) {
  const tokens = getThemeTokens(settings.theme);
  const textScale = getTextScale(settings.fontScale);

  const [showAdd, setShowAdd] = useState(false);
  const [customName, setCustomName] = useState('');
  const [customUrl, setCustomUrl] = useState('');

  const activeStation = stations.find((s) => s.id === activeStationId) || null;

  const handleVolume = async (direction: 'up' | 'down') => {
    const res = await adjustDeviceVolume('media', direction);
    if (!res.supported) {
      onPlayFeedback(direction === 'up' ? 'Bitte Lauter-Taste am Gerät nutzen' : 'Bitte Leiser-Taste nutzen');
    }
  };

  const handleCreateStation = (e: React.FormEvent) => {
    e.preventDefault();
    if (!customName.trim() || !customUrl.trim().startsWith('https://')) return;
    onAddStation(customName.trim(), 'Eigener Sender', customUrl.trim());
    setCustomName('');
    setCustomUrl('');
    setShowAdd(false);
    onPlayFeedback('Neuer Radiosender gespeichert');
  };

  return (
    <div className="flex flex-col gap-5">
      <div>
        <h1 className={`${textScale.sectionTitle} ${tokens.textPrimary} flex items-center gap-3`}>
          <Radio className="w-8 h-8 text-[#8D72CE] shrink-0" />
          <span>Radio & Hör-Ecke</span>
        </h1>
        <p className={`text-lg mt-1 ${tokens.textSecondary}`}>
          Tippen Sie einfach auf Ihren Lieblingssender zum Anhören.
        </p>
      </div>

      {/* Now Playing Banner */}
      {activeStation && (
        <div
          className={`rounded-3xl p-5 sm:p-6 border-2 flex flex-col gap-4 ${
            tokens.isContrast
              ? 'bg-[#111111] text-white border-[#FFE600]'
              : 'bg-[#8D72CE] text-white border-[#7356B8]'
          }`}
        >
          <div className="flex items-center justify-between gap-3">
            <div className="min-w-0">
              <div className="text-base font-bold opacity-90">
                {radioLoading ? 'Verbindet mit Sender…' : 'Läuft gerade'}
              </div>
              <div className="font-display text-2xl sm:text-3xl font-extrabold truncate">
                {activeStation.name}
              </div>
              <div className="text-base opacity-90">{activeStation.genre}</div>
            </div>
            {radioLoading && <Loader2 className="w-9 h-9 animate-spin shrink-0" />}
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
            <button
              type="button"
              onClick={() => void handleVolume('down')}
              className="senior-tactile w-full min-h-[58px] px-4 py-3 rounded-2xl bg-white/20 hover:bg-white/30 text-white text-lg font-extrabold flex items-center justify-center gap-2 cursor-pointer"
            >
              <Volume1 className="w-6 h-6" />
              <span>Leiser −</span>
            </button>
            <button
              type="button"
              onClick={() => void handleVolume('up')}
              className="senior-tactile w-full min-h-[58px] px-4 py-3 rounded-2xl bg-white/20 hover:bg-white/30 text-white text-lg font-extrabold flex items-center justify-center gap-2 cursor-pointer"
            >
              <Volume2 className="w-6 h-6" />
              <span>Lauter +</span>
            </button>
            <button
              type="button"
              onClick={() => {
                onStopRadio();
                onPlayFeedback('Radio ausgeschaltet');
              }}
              className="senior-tactile w-full min-h-[58px] px-4 py-3 rounded-2xl bg-[#B91C1C] hover:bg-[#991B1B] text-white text-lg font-extrabold flex items-center justify-center gap-2 cursor-pointer"
            >
              <Square className="w-5 h-5 fill-current" />
              <span>Radio stoppen</span>
            </button>
          </div>

          {/* Gentle Sleep Timer */}
          <div className="pt-2 border-t border-white/20 flex flex-col gap-2">
            <div className="text-base font-bold flex items-center gap-2">
              <Moon className="w-5 h-5" />
              <span>
                {sleepMinutesLeft !== null
                  ? `Schlaf-Timer: schaltet in ${sleepMinutesLeft} Min automatisch ab`
                  : 'Schlaf-Timer (automatisch abschalten):'}
              </span>
            </div>
            <div className="grid grid-cols-3 gap-2">
              {[15, 30].map((mins) => (
                <button
                  key={mins}
                  type="button"
                  onClick={() => {
                    onSetSleepTimer(mins);
                    onPlayFeedback(`Radio schaltet in ${mins} Minuten automatisch aus`);
                  }}
                  className="senior-tactile w-full min-h-[48px] px-3 py-2 rounded-xl bg-white text-[#43535A] text-base font-extrabold cursor-pointer"
                >
                  {mins} Min
                </button>
              ))}
              <button
                type="button"
                onClick={() => {
                  onSetSleepTimer(null);
                  onPlayFeedback('Schlaf-Timer ausgeschaltet');
                }}
                className="senior-tactile w-full min-h-[48px] px-3 py-2 rounded-xl bg-white/20 text-white text-base font-extrabold cursor-pointer"
              >
                Aus
              </button>
            </div>
          </div>
        </div>
      )}

      {radioError && (
        <div
          role="alert"
          className="rounded-3xl p-4 bg-red-50 dark:bg-red-950/60 border-2 border-red-400 text-red-900 dark:text-red-100 text-lg font-bold"
        >
          {radioError}
        </div>
      )}

      {/* Station Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
        {stations.map((station) => {
          const isCurrent = station.id === activeStationId;
          return (
            <button
              key={station.id}
              type="button"
              onClick={() => {
                if (isCurrent) {
                  onStopRadio();
                } else {
                  onPlayStation(station);
                }
              }}
              className={`senior-tactile w-full min-h-[92px] rounded-3xl p-5 flex items-center justify-between gap-4 text-left cursor-pointer border-2 ${
                isCurrent
                  ? tokens.accentButton
                  : `${tokens.surface} ${tokens.surfaceHover}`
              }`}
            >
              <div className="min-w-0 flex-1">
                <div className="font-display text-xl sm:text-2xl font-extrabold leading-tight">
                  {station.name}
                </div>
                <div className={`text-base font-bold mt-1 ${isCurrent ? 'opacity-90' : tokens.textSecondary}`}>
                  {station.genre}
                </div>
              </div>
              <span
                className={`px-4 py-2 rounded-2xl text-base sm:text-lg font-extrabold shrink-0 ${
                  isCurrent
                    ? 'bg-white text-[#43535A]'
                    : 'bg-[#F4B070] text-[#43535A]'
                }`}
              >
                {isCurrent ? 'Stopp' : 'Hören'}
              </span>
            </button>
          );
        })}
      </div>

      {/* Add Custom HTTPS Station */}
      <div className={`rounded-3xl p-4 sm:p-5 flex flex-col gap-3 ${tokens.surface}`}>
        <button
          type="button"
          onClick={() => setShowAdd((v) => !v)}
          className={`senior-tactile w-full min-h-[56px] px-4 py-3 rounded-2xl text-lg font-extrabold flex items-center justify-center gap-2 cursor-pointer ${tokens.secondaryButton}`}
        >
          <Plus className="w-5 h-5" />
          <span>{showAdd ? 'Formular schließen' : 'Eigenen Sender hinzufügen'}</span>
        </button>

        {showAdd && (
          <form onSubmit={handleCreateStation} className="flex flex-col gap-3 pt-2">
            <input
              type="text"
              value={customName}
              onChange={(e) => setCustomName(e.target.value)}
              placeholder="Sendername (z. B. SWR4)"
              className={`w-full min-h-[54px] rounded-2xl px-4 py-3 text-lg ${tokens.inputBg}`}
            />
            <input
              type="url"
              value={customUrl}
              onChange={(e) => setCustomUrl(e.target.value)}
              placeholder="HTTPS Stream-Adresse (https://…)"
              className={`w-full min-h-[54px] rounded-2xl px-4 py-3 text-lg ${tokens.inputBg}`}
            />
            <button
              type="submit"
              disabled={!customName.trim() || !customUrl.trim().startsWith('https://')}
              className={`senior-tactile w-full min-h-[56px] px-5 py-3 rounded-2xl text-lg font-extrabold cursor-pointer disabled:opacity-50 ${tokens.accentButton}`}
            >
              Sender speichern
            </button>
          </form>
        )}
      </div>
    </div>
  );
}
