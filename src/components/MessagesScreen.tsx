import { useState } from 'react';
import { ArrowLeft, Send, Volume2 } from 'lucide-react';
import { Contact, Conversation, LauncherSettings } from '../types/launcher';
import { getTextScale, getThemeTokens } from '../utils/themeClasses';
import { speakGerman } from '../utils/speech';
import { ResilientImage } from './ResilientImage';

interface MessagesScreenProps {
  settings: LauncherSettings;
  contacts: Contact[];
  conversations: Conversation[];
  onSendMessage: (contactId: string, text: string) => void;
  onMarkRead: (contactId: string) => void;
  onPlayFeedback: (spoken?: string) => void;
}

const QUICK_REPLIES = [
  'Mir geht es gut!',
  'Ruf mich bitte an.',
  'Danke schön!',
  'Ich freue mich!',
];

export function MessagesScreen({
  settings,
  contacts,
  conversations,
  onSendMessage,
  onMarkRead,
  onPlayFeedback,
}: MessagesScreenProps) {
  const tokens = getThemeTokens(settings.theme);
  const textScale = getTextScale(settings.fontScale);
  const [selectedContactId, setSelectedContactId] = useState<string | null>(null);
  const [draft, setDraft] = useState('');

  const selectedContact = contacts.find((c) => c.id === selectedContactId);
  const selectedConversation = conversations.find(
    (c) => c.contactId === selectedContactId
  );

  const handleOpenChat = (contact: Contact) => {
    setSelectedContactId(contact.id);
    onMarkRead(contact.id);
    onPlayFeedback(`Nachrichten von ${contact.name}`);
  };

  const handleSend = (textToSend: string) => {
    const clean = textToSend.trim();
    if (!clean || !selectedContactId) return;
    onSendMessage(selectedContactId, clean);
    setDraft('');
    onPlayFeedback('Nachricht gesendet');
  };

  if (selectedContact && selectedConversation) {
    return (
      <div className="flex flex-col gap-5">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <button
            type="button"
            onClick={() => {
              setSelectedContactId(null);
              onPlayFeedback('Zurück zur Nachrichtenliste');
            }}
            className={`senior-tactile w-full sm:w-auto min-h-[60px] px-5 py-3 rounded-2xl flex items-center justify-center gap-3 text-xl font-bold cursor-pointer ${tokens.secondaryButton}`}
          >
            <ArrowLeft className="w-6 h-6 shrink-0" strokeWidth={2.5} />
            <span>Alle Nachrichten</span>
          </button>

          <div className="flex items-center gap-3">
            {settings.displayMode !== 'text_only' && (
              <ResilientImage
                src={selectedContact.photoUrl}
                alt={selectedContact.name}
                fallbackLabel={selectedContact.initials}
                fallbackColor={selectedContact.accentColor}
                className="w-14 h-14 rounded-2xl object-cover border-2 border-slate-300"
              />
            )}
            <div>
              <h1 className={`${textScale.sectionTitle} ${tokens.textPrimary}`}>
                {selectedContact.name}
              </h1>
              <p className={`text-base ${tokens.textSecondary}`}>
                {selectedContact.relation}
              </p>
            </div>
          </div>
        </div>

        {/* Message List */}
        <div className={`rounded-3xl p-5 sm:p-6 flex flex-col gap-4 ${tokens.surface}`}>
          {selectedConversation.messages.map((msg) => {
            const isMe = msg.sender === 'me';
            return (
              <div
                key={msg.id}
                className={`flex flex-col ${isMe ? 'items-end' : 'items-start'}`}
              >
                <div
                  className={`max-w-[92%] sm:max-w-[80%] rounded-3xl p-5 border-2 ${
                    isMe
                      ? tokens.isContrast
                        ? 'bg-[#FFE600] text-black border-[#FFE600]'
                        : 'bg-[#8D72CE] text-white border-[#7356B8]'
                      : tokens.isContrast
                        ? 'bg-[#1D1D1D] text-white border-[#FFE600]'
                        : 'bg-[#F1EFEA] text-[#43535A] border-[#DDD8CE] dark:bg-[#2B373D] dark:text-[#F8F7F4] dark:border-[#4F6068]'
                  }`}
                >
                  <p className={`${textScale.body} font-medium`}>{msg.text}</p>
                  <div className="mt-3 flex items-center justify-between gap-4">
                    <span
                      className={`text-base font-bold tabular-nums ${
                        isMe
                          ? tokens.isContrast
                            ? 'text-black/80'
                            : 'text-white/85'
                          : tokens.textSecondary
                      }`}
                    >
                      {isMe ? 'Sie' : selectedContact.name} · {msg.time}
                    </span>

                    <button
                      type="button"
                      onClick={() => speakGerman(msg.text)}
                      className={`senior-tactile min-h-[44px] px-4 py-2 rounded-xl flex items-center gap-2 text-base font-bold cursor-pointer ${
                        isMe
                          ? tokens.isContrast
                            ? 'bg-black text-[#FFE600]'
                            : 'bg-white/20 text-white hover:bg-white/30'
                          : tokens.secondaryButton
                      }`}
                    >
                      <Volume2 className="w-5 h-5 shrink-0" />
                      <span className="whitespace-nowrap">Vorlesen</span>
                    </button>
                  </div>
                </div>
              </div>
            );
          })}
        </div>

        {/* Giant 1-Tap Quick Replies */}
        <div>
          <h2 className={`${textScale.label} ${tokens.textSecondary} mb-3`}>
            Schnelle Antwort mit 1 Tippen:
          </h2>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            {QUICK_REPLIES.map((reply) => (
              <button
                key={reply}
                type="button"
                onClick={() => handleSend(reply)}
                className={`senior-tactile min-h-[64px] rounded-2xl px-5 py-4 text-left text-xl font-bold cursor-pointer ${tokens.secondaryButton}`}
              >
                {reply}
              </button>
            ))}
          </div>
        </div>

        {/* Simple Large Input */}
        <form
          onSubmit={(e) => {
            e.preventDefault();
            handleSend(draft);
          }}
          className="flex flex-col sm:flex-row gap-3"
        >
          <input
            type="text"
            value={draft}
            onChange={(e) => setDraft(e.target.value)}
            placeholder="Eigene Nachricht schreiben…"
            className={`flex-1 min-h-[64px] rounded-2xl px-5 py-3 text-xl ${tokens.inputBg}`}
          />
          <button
            type="submit"
            disabled={draft.trim().length === 0}
            className={`senior-tactile w-full sm:w-auto min-h-[64px] px-7 py-4 rounded-2xl flex items-center justify-center gap-3 text-xl font-extrabold cursor-pointer ${
              draft.trim().length > 0
                ? 'bg-[#8D72CE] hover:bg-[#7A5EC0] text-white border-2 border-[#7356B8]'
                : 'bg-slate-300 text-slate-600 border-2 border-slate-300 cursor-not-allowed dark:bg-slate-800 dark:text-slate-500 dark:border-slate-700'
            }`}
          >
            <Send className="w-6 h-6 shrink-0" />
            <span>Senden</span>
          </button>
        </form>
      </div>
    );
  }

  return (
    <div className="flex flex-col gap-5">
      <h1 className={`${textScale.sectionTitle} ${tokens.textPrimary}`}>
        Ihre Nachrichten
      </h1>

      <div className="grid grid-cols-1 gap-4">
        {contacts.map((contact) => {
          const conv = conversations.find((c) => c.contactId === contact.id);
          const lastMsg = conv?.messages[conv.messages.length - 1];
          const unread = conv?.unread ?? 0;

          return (
            <button
              key={contact.id}
              type="button"
              onClick={() => handleOpenChat(contact)}
              className={`senior-tactile rounded-3xl p-5 sm:p-6 flex items-center gap-5 text-left cursor-pointer ${tokens.surface} ${tokens.surfaceHover}`}
            >
              {settings.displayMode !== 'text_only' && (
                <ResilientImage
                  src={contact.photoUrl}
                  alt={contact.name}
                  fallbackLabel={contact.initials}
                  fallbackColor={contact.accentColor}
                  className="w-20 h-20 sm:w-24 sm:h-24 rounded-2xl object-cover shrink-0 border-2 border-slate-200 dark:border-slate-700"
                />
              )}
              <div className="min-w-0 flex-1">
                <div className="flex flex-wrap items-baseline justify-between gap-2">
                  <span className={`${textScale.tileTitle} ${tokens.textPrimary}`}>
                    {contact.name}
                  </span>
                  <span className={`text-lg font-bold ${tokens.textSecondary}`}>
                    {unread > 0
                      ? `${unread} neu · ${lastMsg?.time ?? ''}`
                      : lastMsg?.time ?? 'Neu'}
                  </span>
                </div>
                <p
                  className={`${textScale.body} ${tokens.textSecondary} mt-1 line-clamp-2`}
                >
                  {lastMsg ? lastMsg.text : 'Noch keine Nachrichten'}
                </p>
              </div>
            </button>
          );
        })}
      </div>
    </div>
  );
}
