import { useState } from 'react';
import {
  Check,
  ClipboardList,
  Mic,
  Plus,
  ShoppingBasket,
  Trash2,
  Volume2,
} from 'lucide-react';
import { LauncherSettings, ShoppingItem, VoiceNote } from '../types/launcher';
import { getTextScale, getThemeTokens } from '../utils/themeClasses';
import { startVoiceDictation } from '../utils/nativeDevice';

interface NotesShoppingScreenProps {
  settings: LauncherSettings;
  shoppingItems: ShoppingItem[];
  notes: VoiceNote[];
  onAddShoppingItem: (text: string) => void;
  onToggleShoppingItem: (id: string) => void;
  onClearCheckedShopping: () => void;
  onDeleteShoppingItem: (id: string) => void;
  onAddNote: (text: string) => void;
  onDeleteNote: (id: string) => void;
  onPlayFeedback: (spoken?: string) => void;
}

const QUICK_SHOPPING = ['Milch', 'Brot', 'Äpfel', 'Butter', 'Wasser', 'Kaffee', 'Apotheke', 'Eier'];

export function NotesShoppingScreen({
  settings,
  shoppingItems,
  notes,
  onAddShoppingItem,
  onToggleShoppingItem,
  onClearCheckedShopping,
  onDeleteShoppingItem,
  onAddNote,
  onDeleteNote,
  onPlayFeedback,
}: NotesShoppingScreenProps) {
  const tokens = getThemeTokens(settings.theme);
  const textScale = getTextScale(settings.fontScale);

  const [tab, setTab] = useState<'shopping' | 'notes'>('shopping');
  const [inputText, setInputText] = useState('');
  const [listening, setListening] = useState(false);
  const [voiceError, setVoiceError] = useState('');

  const handleVoiceAdd = async () => {
    setVoiceError('');
    setListening(true);
    try {
      const prompt =
        tab === 'shopping'
          ? 'Was soll auf die Einkaufsliste? (z. B. Milch und Brot)'
          : 'Bitte sprechen Sie Ihre Notiz…';
      const spoken = await startVoiceDictation(prompt);
      if (spoken) {
        if (tab === 'shopping') {
          // Split spoken "Milch und Brot, Äpfel" cleanly into separate shopping items
          const parts = spoken
            .split(/,| und /i)
            .map((p) => p.trim())
            .filter(Boolean);
          parts.forEach((part) => onAddShoppingItem(part));
          onPlayFeedback(`Auf die Einkaufsliste gesetzt: ${parts.join(', ')}`);
        } else {
          onAddNote(spoken);
          onPlayFeedback('Sprachnotiz gespeichert');
        }
      }
    } catch (err) {
      setVoiceError(
        err instanceof Error ? err.message : 'Spracheingabe konnte nicht gestartet werden.'
      );
    } finally {
      setListening(false);
    }
  };

  const handleManualSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = inputText.trim();
    if (!trimmed) return;
    if (tab === 'shopping') {
      onAddShoppingItem(trimmed);
      onPlayFeedback(`${trimmed} auf die Einkaufsliste gesetzt`);
    } else {
      onAddNote(trimmed);
      onPlayFeedback('Notiz gespeichert');
    }
    setInputText('');
  };

  const handleReadAloud = () => {
    if (tab === 'shopping') {
      const open = shoppingItems.filter((i) => !i.checked);
      if (open.length === 0) {
        onPlayFeedback('Ihre Einkaufsliste ist im Moment leer.');
      } else {
        onPlayFeedback(`Auf Ihrer Einkaufsliste steht: ${open.map((i) => i.text).join(', ')}.`);
      }
      return;
    }
    if (notes.length === 0) {
      onPlayFeedback('Sie haben noch keine Notizen gespeichert.');
    } else {
      const text = notes
        .slice(0, 5)
        .map((n, idx) => `Notiz ${idx + 1}: ${n.text}`)
        .join('. ');
      onPlayFeedback(text);
    }
  };

  const checkedCount = shoppingItems.filter((i) => i.checked).length;

  return (
    <div className="flex flex-col gap-5">
      <div>
        <h1 className={`${textScale.sectionTitle} ${tokens.textPrimary} flex items-center gap-3`}>
          <ShoppingBasket className="w-8 h-8 text-[#8D72CE] shrink-0" />
          <span>Einkaufsliste & Notizen</span>
        </h1>
        <p className={`text-lg mt-1 ${tokens.textSecondary}`}>
          Einfach einsprechen oder antippen – nichts mehr vergessen.
        </p>
      </div>

      {/* Mode Switch Tabs */}
      <div className="grid grid-cols-2 gap-3">
        <button
          type="button"
          onClick={() => {
            setTab('shopping');
            onPlayFeedback('Einkaufsliste');
          }}
          className={`senior-tactile w-full min-h-[64px] px-4 py-3 rounded-2xl text-lg sm:text-xl font-extrabold flex items-center justify-center gap-2 cursor-pointer ${
            tab === 'shopping' ? tokens.accentButton : tokens.secondaryButton
          }`}
        >
          <ShoppingBasket className="w-6 h-6 shrink-0" />
          <span>Einkauf ({shoppingItems.filter((i) => !i.checked).length})</span>
        </button>

        <button
          type="button"
          onClick={() => {
            setTab('notes');
            onPlayFeedback('Sprachnotizen');
          }}
          className={`senior-tactile w-full min-h-[64px] px-4 py-3 rounded-2xl text-lg sm:text-xl font-extrabold flex items-center justify-center gap-2 cursor-pointer ${
            tab === 'notes' ? tokens.accentButton : tokens.secondaryButton
          }`}
        >
          <ClipboardList className="w-6 h-6 shrink-0" />
          <span>Notizen ({notes.length})</span>
        </button>
      </div>

      {/* Giant Voice Dictation + Read Aloud Row */}
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
        <button
          type="button"
          onClick={() => void handleVoiceAdd()}
          disabled={listening}
          className={`senior-tactile w-full min-h-[72px] px-5 py-3.5 rounded-2xl text-xl font-extrabold flex items-center justify-center gap-3 cursor-pointer disabled:opacity-60 ${
            tokens.isContrast
              ? 'bg-[#FFE600] text-black border-2 border-[#FFE600]'
              : 'bg-[#F4B070] hover:bg-[#EA9F59] text-[#43535A] border-2 border-[#D98F4A]'
          }`}
        >
          <Mic className="w-7 h-7 shrink-0" />
          <span>
            {listening
              ? 'Ich höre zu…'
              : tab === 'shopping'
                ? 'Per Sprache hinzufügen'
                : 'Notiz einsprechen'}
          </span>
        </button>

        <button
          type="button"
          onClick={handleReadAloud}
          className={`senior-tactile w-full min-h-[72px] px-5 py-3.5 rounded-2xl text-xl font-extrabold flex items-center justify-center gap-3 cursor-pointer ${tokens.accentButton}`}
        >
          <Volume2 className="w-7 h-7 shrink-0" />
          <span>{tab === 'shopping' ? 'Liste vorlesen' : 'Notizen vorlesen'}</span>
        </button>
      </div>

      {voiceError && (
        <div
          role="alert"
          className="rounded-3xl p-4 bg-red-50 dark:bg-red-950/60 border-2 border-red-400 text-red-900 dark:text-red-100 text-lg font-bold"
        >
          {voiceError}
        </div>
      )}

      {/* Text Input Fallback */}
      <form onSubmit={handleManualSubmit} className={`rounded-3xl p-4 sm:p-5 flex flex-col sm:flex-row gap-3 ${tokens.surface}`}>
        <input
          type="text"
          value={inputText}
          onChange={(e) => setInputText(e.target.value)}
          placeholder={
            tab === 'shopping' ? 'Artikel eintippen (z. B. Käse)…' : 'Notiz eintippen…'
          }
          className={`flex-1 min-h-[58px] rounded-2xl px-4 py-3 text-xl ${tokens.inputBg}`}
        />
        <button
          type="submit"
          disabled={!inputText.trim()}
          className={`senior-tactile w-full sm:w-auto min-h-[58px] px-6 py-3 rounded-2xl text-xl font-extrabold flex items-center justify-center gap-2 cursor-pointer disabled:opacity-50 ${tokens.accentButton}`}
        >
          <Plus className="w-6 h-6" />
          <span>Speichern</span>
        </button>
      </form>

      {/* SHOPPING TAB */}
      {tab === 'shopping' && (
        <>
          <div className={`rounded-3xl p-4 sm:p-5 flex flex-col gap-3 ${tokens.surface}`}>
            <div className={`text-lg font-extrabold ${tokens.textPrimary}`}>
              Schnell hinzufügen (1 Tippen):
            </div>
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
              {QUICK_SHOPPING.map((item) => (
                <button
                  key={item}
                  type="button"
                  onClick={() => {
                    onAddShoppingItem(item);
                    onPlayFeedback(`${item} hinzugefügt`);
                  }}
                  className={`senior-tactile w-full min-h-[54px] px-3 py-2 rounded-2xl text-lg font-extrabold cursor-pointer ${tokens.secondaryButton}`}
                >
                  + {item}
                </button>
              ))}
            </div>
          </div>

          <section className={`rounded-3xl p-4 sm:p-6 flex flex-col gap-3 ${tokens.surface}`}>
            <div className="flex items-center justify-between gap-3 flex-wrap">
              <h2 className={`${textScale.tileTitle} ${tokens.textPrimary}`}>
                Meine Einkaufsliste
              </h2>
              {checkedCount > 0 && (
                <button
                  type="button"
                  onClick={() => {
                    onClearCheckedShopping();
                    onPlayFeedback('Erledigte Artikel entfernt');
                  }}
                  className={`senior-tactile w-full sm:w-auto min-h-[50px] px-4 py-2 rounded-2xl text-base font-extrabold cursor-pointer ${tokens.secondaryButton}`}
                >
                  Erledigte löschen ({checkedCount})
                </button>
              )}
            </div>

            {shoppingItems.length === 0 ? (
              <p className={`text-lg ${tokens.textSecondary}`}>
                Noch nichts auf der Liste. Tippen Sie oben auf „Per Sprache hinzufügen“ oder einen Schnell-Artikel.
              </p>
            ) : (
              <div className="flex flex-col gap-3">
                {shoppingItems.map((item) => (
                  <div
                    key={item.id}
                    className={`rounded-2xl p-3 flex items-center justify-between gap-3 ${tokens.surfaceSubtle}`}
                  >
                    <button
                      type="button"
                      onClick={() => {
                        onToggleShoppingItem(item.id);
                        onPlayFeedback(
                          item.checked ? `${item.text} wieder offen` : `${item.text} abgehakt`
                        );
                      }}
                      className="flex items-center gap-3.5 text-left flex-1 min-w-0 min-h-[56px] cursor-pointer"
                    >
                      <span
                        className={`w-10 h-10 rounded-xl flex items-center justify-center shrink-0 border-2 ${
                          item.checked
                            ? 'bg-[#146C43] border-[#146C43] text-white'
                            : 'bg-white dark:bg-slate-800 border-slate-400'
                        }`}
                      >
                        {item.checked && <Check className="w-6 h-6" strokeWidth={3} />}
                      </span>
                      <span
                        className={`text-xl sm:text-2xl font-extrabold break-words ${
                          item.checked ? 'line-through opacity-60' : tokens.textPrimary
                        }`}
                      >
                        {item.text}
                      </span>
                    </button>
                    <button
                      type="button"
                      onClick={() => onDeleteShoppingItem(item.id)}
                      aria-label={`${item.text} löschen`}
                      className={`senior-tactile min-h-[50px] min-w-[50px] rounded-xl flex items-center justify-center shrink-0 cursor-pointer ${tokens.secondaryButton}`}
                    >
                      <Trash2 className="w-5 h-5" />
                    </button>
                  </div>
                ))}
              </div>
            )}
          </section>
        </>
      )}

      {/* NOTES TAB */}
      {tab === 'notes' && (
        <section className={`rounded-3xl p-4 sm:p-6 flex flex-col gap-3 ${tokens.surface}`}>
          <h2 className={`${textScale.tileTitle} ${tokens.textPrimary}`}>
            Gespeicherte Notizen
          </h2>
          {notes.length === 0 ? (
            <p className={`text-lg ${tokens.textSecondary}`}>
              Noch keine Notizen vorhanden. Tippen Sie auf „Notiz einsprechen“, um etwas festzuhalten.
            </p>
          ) : (
            <div className="flex flex-col gap-3">
              {notes.map((note) => (
                <div
                  key={note.id}
                  className={`rounded-2xl p-4 flex flex-col gap-3 ${tokens.surfaceSubtle}`}
                >
                  <div className={`text-xl sm:text-2xl font-extrabold leading-snug ${tokens.textPrimary}`}>
                    {note.text}
                  </div>
                  <div className="flex items-center justify-between gap-2 flex-wrap">
                    <span className={`text-base font-bold ${tokens.textSecondary}`}>
                      {note.createdAt}
                    </span>
                    <div className="grid grid-cols-2 gap-2 w-full sm:w-auto">
                      <button
                        type="button"
                        onClick={() => onPlayFeedback(note.text)}
                        className={`senior-tactile w-full min-h-[48px] px-4 py-2 rounded-xl text-base font-extrabold flex items-center justify-center gap-1.5 cursor-pointer ${tokens.accentButton}`}
                      >
                        <Volume2 className="w-5 h-5" />
                        <span>Vorlesen</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => onDeleteNote(note.id)}
                        className={`senior-tactile w-full min-h-[48px] px-4 py-2 rounded-xl text-base font-extrabold flex items-center justify-center gap-1.5 cursor-pointer ${tokens.secondaryButton}`}
                      >
                        <Trash2 className="w-5 h-5" />
                        <span>Löschen</span>
                      </button>
                    </div>
                  </div>
                </div>
              ))}
            </div>
          )}
        </section>
      )}
    </div>
  );
}
