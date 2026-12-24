import { createContext, useContext, useState, type ReactNode } from 'react';

export type Lang = 'en' | 'ta';

const en = {
  today: 'Today',
  pyq: 'PYQ Bank',
  mistakes: 'Mistakes',
  hi: 'Hi',
  snap: 'Snap & Done',
  skip: 'Skip / 8 AM',
  undo: 'Undo skip',
  redoNote: 'Mentor asked for a redo. Snap it again.',
  pending: 'Pending',
  until8: 'Until 8:00 AM Grace',
  done: 'Done',
  doneGrace: 'Done in Morning Grace',
  redo: 'Redo',
  skipped: 'Skipped',
  upload8: 'Upload before 8:00 AM IST',
  pickReason: 'Tap one reason. No typing needed.',
  cancel: 'Cancel',
  rHeavy: 'Heavy homework',
  rTest: 'School test tomorrow',
  rUnwell: 'Not feeling well',
  rMorning: 'Need morning time',
  rMissed: 'Missed deadline',
  rMorningHint: 'You can still upload until 8:00 AM',
  restTitle: 'Rest Day 🌿',
  restBody: 'No uploads today. Relax, your streak is safe.',
  bonus: 'Bonus revision',
  bonusEmpty: 'Bonus cards show up here when your mentor adds them.',
  notAssigned: 'Not assigned yet',
  practice: 'Practice today',
  streak: 'day streak',
  streakFrozen: 'Streak paused (rest day)',
  marksWeek: 'marks this week',
  marks: 'marks',
  saving: 'Saving photo…',
  saved: 'Saved ✓',
  undone: 'Skip undone',
  signOut: 'Sign out',
  feedback: 'Mentor says',
  tooLate: 'Morning grace is over. Ask your mentor.',
  mistakesTitle: 'Mistake Vault',
  dueToday: 'Revise today',
  upcoming: 'Coming up',
  mastered: 'Mastered',
  revised: 'Revised ✓',
  weekGrid: 'This week',
  accuracy: 'Chapter accuracy',
  none: 'Nothing here yet.',
  lang: 'தமிழ்',
};

const ta: typeof en = {
  today: 'இன்று',
  pyq: 'முந்தைய வினாத்தாள்',
  mistakes: 'தவறுகள்',
  hi: 'வணக்கம்',
  snap: 'படம் எடு & முடி',
  skip: 'தவிர் / காலை 8',
  undo: 'தவிர்ப்பை நீக்கு',
  redoNote: 'மீண்டும் செய்ய சொல்லியுள்ளார். மீண்டும் படம் எடு.',
  pending: 'நிலுவை',
  until8: 'காலை 8 மணி வரை',
  done: 'முடிந்தது',
  doneGrace: 'காலை அவகாசத்தில் முடிந்தது',
  redo: 'மீண்டும் செய்',
  skipped: 'தவிர்க்கப்பட்டது',
  upload8: 'காலை 8:00 மணிக்கு முன் பதிவேற்று',
  pickReason: 'ஒரு காரணத்தைத் தொடவும். எழுத வேண்டாம்.',
  cancel: 'ரத்து',
  rHeavy: 'அதிக வீட்டுப்பாடம்',
  rTest: 'நாளை பள்ளித் தேர்வு',
  rUnwell: 'உடல்நிலை சரியில்லை',
  rMorning: 'காலையில் நேரம் வேண்டும்',
  rMissed: 'நேரம் தவறியது',
  rMorningHint: 'காலை 8:00 மணி வரை பதிவேற்றலாம்',
  restTitle: 'ஓய்வு நாள் 🌿',
  restBody: 'இன்று பதிவேற்றம் தேவையில்லை. ஓய்வெடு, உன் தொடர் பாதுகாப்பாக உள்ளது.',
  bonus: 'கூடுதல் திருப்புதல்',
  bonusEmpty: 'வழிகாட்டி சேர்க்கும்போது கூடுதல் கேள்விகள் இங்கு தோன்றும்.',
  notAssigned: 'இன்னும் ஒதுக்கப்படவில்லை',
  practice: 'இன்று பயிற்சி',
  streak: 'நாள் தொடர்',
  streakFrozen: 'தொடர் நிறுத்தப்பட்டது (ஓய்வு நாள்)',
  marksWeek: 'இந்த வார மதிப்பெண்',
  marks: 'மதிப்பெண்',
  saving: 'படம் சேமிக்கிறது…',
  saved: 'சேமிக்கப்பட்டது ✓',
  undone: 'தவிர்ப்பு நீக்கப்பட்டது',
  signOut: 'வெளியேறு',
  feedback: 'வழிகாட்டி கூறுவது',
  tooLate: 'காலை அவகாசம் முடிந்தது. வழிகாட்டியிடம் கேள்.',
  mistakesTitle: 'தவறுகள் பெட்டகம்',
  dueToday: 'இன்று திருப்புதல்',
  upcoming: 'வரவிருப்பவை',
  mastered: 'தேர்ச்சி பெற்றது',
  revised: 'திருப்புதல் முடிந்தது ✓',
  weekGrid: 'இந்த வாரம்',
  accuracy: 'அத்தியாயம் வாரியாக துல்லியம்',
  none: 'இன்னும் எதுவும் இல்லை.',
  lang: 'English',
};

type Dict = typeof en;
const LangCtx = createContext<{ lang: Lang; setLang: (l: Lang) => void; tr: Dict }>({
  lang: 'en',
  setLang: () => {},
  tr: en,
});

export function LangProvider({ children }: { children: ReactNode }) {
  const [lang, setLangState] = useState<Lang>(() => (localStorage.getItem('sslc.lang') === 'ta' ? 'ta' : 'en'));
  const setLang = (l: Lang) => {
    localStorage.setItem('sslc.lang', l);
    setLangState(l);
  };
  return <LangCtx.Provider value={{ lang, setLang, tr: lang === 'ta' ? ta : en }}>{children}</LangCtx.Provider>;
}

export const useI18n = () => useContext(LangCtx);
