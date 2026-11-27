import {
  AlbumPhoto,
  Contact,
  Conversation,
  EmergencyPass,
  LauncherSettings,
  ScheduleItem,
  WellnessExercise,
  WellnessProgress,
} from '../types/launcher';

export const ASSET_IMAGES = {
  logo: '/src/assets/images/milo-logo.png',
  anna: '/src/assets/images/contact_anna_1795527117452.jpg',
  markus: '/src/assets/images/contact_markus_1795527129673.jpg',
  drWeber: '/src/assets/images/contact_dr_weber_1795527119435.jpg',
  familyGarden: '/src/assets/images/photo_family_garden_1795527117759.jpg',
  dogWalk: '/src/assets/images/photo_dog_walk_1795527115590.jpg',
  exerciseShoulders: '/src/assets/images/exercise_shoulders_1795527661673.jpg',
  exerciseArms: '/src/assets/images/exercise_arms_1795527663719.jpg',
  exerciseFeet: '/src/assets/images/exercise_feet_1795527663534.jpg',
  exerciseBalance: '/src/assets/images/exercise_balance_1795527664439.jpg',
} as const;

export const INITIAL_CONTACTS: Contact[] = [
  {
    id: 'anna',
    name: 'Anna',
    relation: 'Tochter',
    phone: '0171 482 93 10',
    photoUrl: ASSET_IMAGES.anna,
    initials: 'AN',
    accentColor: '#146C43',
    isEmergencyPrimary: true,
  },
  {
    id: 'markus',
    name: 'Markus',
    relation: 'Sohn',
    phone: '0172 605 18 44',
    photoUrl: ASSET_IMAGES.markus,
    initials: 'MA',
    accentColor: '#1D4ED8',
  },
  {
    id: 'dr-weber',
    name: 'Dr. Weber',
    relation: 'Hausärztin',
    phone: '089 341 20 90',
    photoUrl: ASSET_IMAGES.drWeber,
    initials: 'DW',
    accentColor: '#0F766E',
  },
];

export const INITIAL_CONVERSATIONS: Conversation[] = [
  {
    contactId: 'anna',
    unread: 1,
    messages: [
      {
        id: 'm1',
        sender: 'them',
        text: 'Hallo Mama! Ich bringe heute um 15 Uhr frischen Apfelkuchen vorbei. Brauchst du noch etwas aus der Apotheke?',
        time: '10:15',
      },
      {
        id: 'm2',
        sender: 'me',
        text: 'Das freut mich sehr! Alles ist da, komm einfach gut her.',
        time: '10:28',
      },
      {
        id: 'm3',
        sender: 'them',
        text: 'Super, bis gleich! Die Kinder freuen sich schon riesig auf dich.',
        time: '11:05',
      },
    ],
  },
  {
    contactId: 'markus',
    unread: 0,
    messages: [
      {
        id: 'm4',
        sender: 'them',
        text: 'Guten Morgen! Bello war heute ganz begeistert im Park. Schau dir nachher gern das neue Foto im Album an.',
        time: 'Gestern',
      },
      {
        id: 'm5',
        sender: 'me',
        text: 'Danke schön, lieber Markus!',
        time: 'Gestern',
      },
    ],
  },
  {
    contactId: 'dr-weber',
    unread: 0,
    messages: [
      {
        id: 'm6',
        sender: 'them',
        text: 'Praxis Dr. Weber: Erinnerung an Ihren Vorsorgetermin am Donnerstag um 10:30 Uhr. Bringen Sie bitte Ihre Versichertenkarte mit.',
        time: 'Montag',
      },
    ],
  },
];

export const INITIAL_PHOTOS: AlbumPhoto[] = [
  {
    id: 'p1',
    title: 'Kaffee & Kuchen im Garten',
    date: 'Sonntag, 16. August',
    caption: 'Die ganze Familie gemeinsam am Gartentisch mit frischem Apfelkuchen und den Enkelkindern.',
    imageUrl: ASSET_IMAGES.familyGarden,
  },
  {
    id: 'p2',
    title: 'Bello beim Spaziergang',
    date: 'Gestern Nachmittag',
    caption: 'Markus war mit Bello im Stadtpark spazieren — ein herrlicher sonniger Tag.',
    imageUrl: ASSET_IMAGES.dogWalk,
  },
  {
    id: 'p3',
    title: 'Anna zwischen den Rosen',
    date: 'Letzte Woche',
    caption: 'Ein schönes Foto von Anna in ihrem Vorgarten.',
    imageUrl: ASSET_IMAGES.anna,
  },
];

function formatIsoDateOffset(daysFromToday: number): string {
  const d = new Date();
  d.setDate(d.getDate() + daysFromToday);
  const yyyy = d.getFullYear();
  const mm = String(d.getMonth() + 1).padStart(2, '0');
  const dd = String(d.getDate()).padStart(2, '0');
  return `${yyyy}-${mm}-${dd}`;
}

export const INITIAL_SCHEDULE: ScheduleItem[] = [
  {
    id: 's1',
    time: '08:00',
    title: 'Morgen-Tabletten',
    detail: 'Blutdruck-Tablette mit einem großen Glas Wasser',
    completed: true,
    category: 'Medikamente',
  },
  {
    id: 's2',
    time: '12:30',
    title: 'Mittagessen & Trinken',
    detail: 'Ausreichend Wasser oder warmen Tee trinken',
    completed: false,
    category: 'Alltag',
  },
  {
    id: 's3',
    time: '15:00',
    title: 'Besuch von Anna',
    detail: 'Anna kommt mit frischem Apfelkuchen vorbei',
    completed: false,
    date: formatIsoDateOffset(0),
    category: 'Familie',
  },
  {
    id: 's4',
    time: '20:00',
    title: 'Abend-Tabletten',
    detail: 'Nach dem Abendessen einnehmen',
    completed: false,
    category: 'Medikamente',
  },
  {
    id: 's5',
    time: '10:30',
    title: 'Vorsorgetermin Dr. Weber',
    detail: 'Versichertenkarte und Medikamentenplan mitbringen',
    completed: false,
    date: formatIsoDateOffset(1),
    category: 'Arzttermin',
  },
  {
    id: 's6',
    time: '14:00',
    title: 'Spaziergang mit Markus & Bello',
    detail: 'Gemütliche Runde im Stadtpark',
    completed: false,
    date: formatIsoDateOffset(3),
    category: 'Familie',
  },
];

export const INITIAL_EMERGENCY_PASS: EmergencyPass = {
  fullName: 'Hildegard Müller',
  birthYear: '1944',
  bloodType: 'A Positiv',
  allergies: 'Penicillin',
  medications: 'Ramipril 5 mg (morgens)',
  address: 'Lindenstraße 14, 80331 München',
};

export const INITIAL_SETTINGS: LauncherSettings = {
  displayMode: 'photo_text',
  theme: 'light',
  fontScale: 'large',
  tileCount: 4,
  speakAloud: false,
  confirmBeforeCall: true,
  soundFeedback: true,
  settingsLockEnabled: true,
  settingsPin: '1234',
};

export const WELLNESS_EXERCISES: WellnessExercise[] = [
  {
    id: 'ex-shoulders',
    title: 'Schultern kreisen',
    benefit: 'Lockert Nacken & Rücken',
    postureLabel: 'Im Sitzen',
    durationSeconds: 45,
    safetyTip: 'Aufrecht auf einem festen Stuhl sitzen und langsam bewegen.',
    imageUrl: ASSET_IMAGES.exerciseShoulders,
    steps: [
      'Setzen Sie sich bequem und aufrecht auf einen festen Stuhl.',
      'Heben Sie beide Schultern sanft zu den Ohren nach oben.',
      'Rollen Sie die Schultern langsam nach hinten und entspannt nach unten.',
    ],
  },
  {
    id: 'ex-arms',
    title: 'Arme sanft strecken',
    benefit: 'Für Beweglichkeit & tiefe Atmung',
    postureLabel: 'Im Sitzen',
    durationSeconds: 45,
    safetyTip: 'Nur so weit heben, wie es sich angenehm und schmerzfrei anfühlt.',
    imageUrl: ASSET_IMAGES.exerciseArms,
    steps: [
      'Atmen Sie tief ein und heben Sie beide Arme langsam nach oben.',
      'Strecken Sie die Finger sanft Richtung Decke und lächeln Sie.',
      'Atmen Sie ruhig aus und senken Sie die Arme wieder gemütlich ab.',
    ],
  },
  {
    id: 'ex-feet',
    title: 'Füße wippen & kreisen',
    benefit: 'Fördert die Durchblutung',
    postureLabel: 'Im Sitzen',
    durationSeconds: 45,
    safetyTip: 'Beide Hände ruhen sicher auf den Oberschenkeln.',
    imageUrl: ASSET_IMAGES.exerciseFeet,
    steps: [
      'Heben Sie zuerst den rechten Fuß ein kleines Stück vom Boden ab.',
      'Ziehen Sie die Zehenspitzen sanft zu sich heran und strecken Sie sie wieder.',
      'Wechseln Sie nach der Hälfte der Zeit gemütlich zum linken Fuß.',
    ],
  },
  {
    id: 'ex-balance',
    title: 'Sicher stehen am Stuhl',
    benefit: 'Stärkt Beine & Gleichgewicht',
    postureLabel: 'Mit Stuhllehne',
    durationSeconds: 45,
    safetyTip: 'Immer mit beiden Händen sicher an der festen Stuhllehne festhalten.',
    imageUrl: ASSET_IMAGES.exerciseBalance,
    steps: [
      'Stellen Sie sich sicher hinter einen stabilen Stuhl und greifen Sie die Lehne.',
      'Heben Sie beide Fersen langsam ein kleines Stück an.',
      'Halten Sie kurz inne und setzen Sie die Fersen wieder ruhig ab.',
    ],
  },
];

export const INITIAL_WELLNESS_PROGRESS: WellnessProgress = {
  completedExerciseIds: [],
  waterGlasses: 2,
  calmBreaths: 0,
};
