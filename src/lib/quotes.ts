/**
 * One-line daily motivation for the student, in Tamil + English.
 * Picked deterministically from the IST date, so both phones show the same line
 * all day and it changes every morning.
 */
export interface Quote {
  ta: string;
  en: string;
}

export const QUOTES: Quote[] = [
  { ta: 'இன்று ஒரு சிறு முயற்சி, நாளை ஒரு பெரிய மாற்றம்.', en: 'A small effort today is a big change tomorrow.' },
  { ta: 'ஒரு நாளும் விடாமல் படி — வெற்றி தானாக வரும்.', en: 'Study without skipping a single day — success follows on its own.' },
  { ta: 'நீ செய்யும் ஒவ்வொரு கணக்கும் உன் மதிப்பெண்ணை உயர்த்துகிறது.', en: 'Every sum you solve quietly raises your score.' },
  { ta: 'கடினமான பாடம் தான் உன்னை வலிமையாக்கும்.', en: 'The hard chapter is the one that makes you strong.' },
  { ta: 'தினமும் 30 நிமிடம், வருடத்தில் 180 மணி நேரம்.', en: '30 minutes a day is 180 hours a year.' },
  { ta: 'தவறு செய்வது தோல்வி இல்லை; திரும்பிப் பார்க்காததே தோல்வி.', en: 'Making a mistake is not failure — never reviewing it is.' },
  { ta: 'உன் வேகம் முக்கியமில்லை, உன் நிலைத்தன்மை முக்கியம்.', en: 'Your speed does not matter; your consistency does.' },
  { ta: 'இன்றைய உழைப்பு, மார்ச் மாதத்தின் நிம்மதி.', en: 'Today’s work becomes March’s calm confidence.' },
  { ta: 'சோர்வு வரும்போது, நீ எவ்வளவு தூரம் வந்திருக்கிறாய் என்று நினை.', en: 'When you feel tired, look at how far you have already come.' },
  { ta: 'ஒரு வினாவுக்கு ஒரு பதில் — நூறு வினாக்கள் நூறு பதில்கள்.', en: 'One question, one answer — a hundred questions build mastery.' },
  { ta: 'நீ தனியாக இல்லை; உன் மென்டர் உன்னுடன் இருக்கிறார்.', en: 'You are not alone — your mentor is right beside you.' },
  { ta: 'படிப்பு என்பது போட்டி அல்ல, பயணம்.', en: 'Studying is a journey, not a race.' },
  { ta: 'இன்று படித்த பாடம் நாளை உன் தன்னம்பிக்கை.', en: 'What you study today becomes your confidence tomorrow.' },
  { ta: 'சிறிய படிகள் தான் பெரிய மலையைத் தாண்ட உதவும்.', en: 'Small steps are what carry you over big mountains.' },
  { ta: 'உன் கையெழுத்து போல, உன் முயற்சியும் தனித்துவமானது.', en: 'Like your handwriting, your effort is unique.' },
  { ta: 'தூக்கம் முக்கியம், ஆனால் ஒரு வினாவையும் விட்டுவிடாதே.', en: 'Sleep matters — but never leave a question behind.' },
  { ta: 'மறந்தால் தவறு; மீண்டும் படித்தால் மதிப்பெண்.', en: 'Forgetting is a slip; revising turns it into marks.' },
  { ta: 'இன்றைய ஒரு பக்கம், நாளைய ஒரு பாடம்.', en: 'One page today is one lesson tomorrow.' },
  { ta: 'நீ முடித்த ஒவ்வொரு வினாவும் ஒரு சிறு வெற்றி.', en: 'Every finished question is a small win.' },
  { ta: 'முயற்சி செய் — முடிவு உன்னைத் தேடி வரும்.', en: 'Just keep trying — results will come looking for you.' },
  { ta: 'நாளை நன்றியுடன் நினைக்கும் வகையில் இன்று படி.', en: 'Study today in a way your future self will thank you for.' },
  { ta: 'ஒரே ஒரு காரணம் போதும்: நீ முடியும்.', en: 'One reason is enough: you can do this.' },
  { ta: 'காலையில் படித்தது மனதில் நீண்ட நேரம் நிற்கும்.', en: 'Morning study stays in your mind the longest.' },
  { ta: 'வீடு வரை செல்லும் பாதை, ஒரு வினாவிலிருந்து தொடங்குகிறது.', en: 'The road to your goal starts with one question.' },
  { ta: 'இன்று உன் மென்டர் சொன்ன ஒரு வார்த்தையை நினைவில் வை.', en: 'Hold on to the one thing your mentor told you today.' },
  { ta: 'பயம் இருந்தாலும் படி — பயம் படிக்கும்போது ஓடிவிடும்.', en: 'Study even when you are afraid — fear leaves when you start.' },
  { ta: 'ஒவ்வொரு நாளும் ஒரு புதிய தொடக்கம்.', en: 'Every single day is a fresh start.' },
  { ta: 'நீ செய்த தவறுகள் தான் உன் சிறந்த ஆசிரியர்.', en: 'Your own mistakes are your best teacher.' },
];

/** Deterministic pick for an IST date (YYYY-MM-DD). */
export function quoteOfDay(date: string): Quote {
  let h = 0;
  for (let i = 0; i < date.length; i++) h = (h * 31 + date.charCodeAt(i)) % 100_000;
  return QUOTES[h % QUOTES.length];
}
