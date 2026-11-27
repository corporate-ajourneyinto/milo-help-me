import { InTouchState, InTouchVoice } from '../types/intouch';

export const INTOUCH_VOICES: { id: InTouchVoice; label: string; description: string }[] = [
  { id: 'Kore', label: 'Kore', description: 'Warm, ruhig und vertraut' },
  { id: 'Zephyr', label: 'Zephyr', description: 'Sanft, klar und freundlich' },
  { id: 'Puck', label: 'Puck', description: 'Herzlich und lebendig' },
];

export const INTOUCH_TOPICS: { id: string; title: string; subtitle: string }[] = [
  {
    id: 'memories',
    title: 'Erinnerungen an früher',
    subtitle: 'Schöne Geschichten aus Kindheit & Jugend erzählen',
  },
  {
    id: 'recipes',
    title: 'Lieblingsrezept & Küche',
    subtitle: 'Kuchen, Sonntagsessen und alte Familienrezepte',
  },
  {
    id: 'today',
    title: 'Wie war mein Tag?',
    subtitle: 'Ein entspanntes Gespräch über heute',
  },
  {
    id: 'music',
    title: 'Musik & Lieblingsorte',
    subtitle: 'Lieder, Ausflüge und Urlaube von damals',
  },
];

export const INITIAL_INTOUCH_STATE: InTouchState = {
  voice: 'Kore',
  caregiverName: 'Anna (Tochter)',
  caregiverPhone: '0171 482 93 10',
  reminders: [
    {
      id: 'rem-med-morning',
      time: '08:00',
      title: 'Morgen-Medikamente',
      category: 'Medikamente',
      caregiverName: 'Anna',
      message:
        'Guten Morgen liebe Mama! Hier ist deine freundliche Erinnerung: Bitte nimm jetzt in Ruhe deine Blutdruck-Tablette mit einem großen Glas Wasser.',
      enabled: true,
    },
    {
      id: 'rem-water',
      time: '11:30',
      title: 'Ein Glas Wasser trinken',
      category: 'Trinken',
      caregiverName: 'Anna',
      message:
        'Hallo Mama! Eine kleine Erinnerung zwischendurch: Gönn dir jetzt bitte ein frisches Glas Wasser oder eine warme Tasse Tee.',
      enabled: true,
    },
    {
      id: 'rem-doctor',
      time: '14:30',
      title: 'Besuch & Termin',
      category: 'Termin',
      caregiverName: 'Anna',
      message:
        'Hallo Mama! Denk bitte daran, um 15 Uhr komme ich mit frischem Apfelkuchen vorbei. Du brauchst nichts vorzubereiten, ich freue mich auf dich!',
      enabled: true,
    },
    {
      id: 'rem-med-evening',
      time: '19:30',
      title: 'Abend-Tabletten',
      category: 'Medikamente',
      caregiverName: 'Markus',
      message:
        'Guten Abend Mama! Bitte denke nach dem Abendessen an deine Abend-Tablette. Ich wünsche dir einen gemütlichen, ruhigen Abend.',
      enabled: true,
    },
  ],
  stories: [
    {
      id: 'story-1',
      title: 'Omas Zwetschgenkuchen im Herbst',
      date: '21. November',
      topic: 'Küche & Familie',
      summary:
        'Hildegard erzählte voller Freude, wie im September immer die ganze Küche nach Zimt und frischem Hefeteig duftete und die Kinder das erste warme Stück direkt vom Blech bekamen.',
      quote: '„Wenn der Duft von Zwetschgenkuchen durchs Haus zog, wusste jeder: Heute ist ein guter Tag.“',
    },
    {
      id: 'story-2',
      title: 'Der erste Sommerurlaub am Gardasee',
      date: '18. November',
      topic: 'Reisen',
      summary:
        'Eine lebhafte Erinnerung an die Fahrt über den Brenner im kleinen Käfer, den ersten italienischen Cappuccino am Ufer und die Zitronenbäume im Garten der Pension.',
      quote: '„Wir hatten kaum Gepäck dabei, aber wir haben die ganze Woche gelacht.“',
    },
  ],
  callLogs: [
    {
      id: 'log-1',
      reminderTitle: 'Morgen-Medikamente',
      time: '08:00',
      outcome: 'answered',
    },
  ],
  consecutiveMissedCount: 0,
  smsAlerts: [],
};
