import { KANNADA, KANNADA_DATE_WORDS } from './kn';

export type Language = 'en' | 'kn';

const NUMBER = /\d+(?:,\d+)*(?:\.\d+)?/g;
const MONTH = '(?:Jan|Feb|Mar|Apr|May|June?|July?|Aug|Sept?|Oct|Nov|Dec)[a-z]*';
// "Mon, 14 Dec", "12 Dec 2026, 8:20 pm" or "December 2026"
const DATE = new RegExp(`^(?:(?:Sun|Mon|Tue|Wed|Thu|Fri|Sat), )?(?:\\d{1,2} )?${MONTH}(?: \\d{4})?(?:, \\d{1,2}:\\d{2} [ap]m)?$`, 'i');

// Sentences built around a name, date or typed word, which a fixed wording cannot cover
const PATTERNS: [RegExp, (...parts: string[]) => string][] = [
  [/^by (.+)$/, (date) => `${kannada(date)} ಒಳಗೆ`],
  [/^Delivery by (.+)$/, (date) => `ಡೆಲಿವರಿ ${kannada(date)}`],
  [/^Member since (.+)$/, (date) => `${kannada(date)} ರಿಂದ ಸದಸ್ಯರು`],
  [/^No matches in (.+)\. Showing results from all categories\.$/, (name) => `${kannada(name)} ವಿಭಾಗದಲ್ಲಿ ಸಿಗಲಿಲ್ಲ. ಎಲ್ಲಾ ವಿಭಾಗಗಳ ಫಲಿತಾಂಶ ತೋರಿಸಲಾಗಿದೆ.`],
  [/^No products match "(.*)"\.$/, (query) => `"${query}" ಗೆ ಯಾವುದೇ ಉತ್ಪನ್ನ ಸಿಗಲಿಲ್ಲ.`],
  [/^(.+) × (\d+)$/, (unit, quantity) => `${kannada(unit)} × ${quantity}`],
  [/^Coupon \((.+)\)$/, (code) => `ಕೂಪನ್ (${code})`],
  [/^(\S+) applied 🎉$/, (code) => `${code} ಅನ್ವಯಿಸಲಾಗಿದೆ 🎉`],
  [/^Transaction Note: (.*)$/, (note) => `ವಹಿವಾಟು ಟಿಪ್ಪಣಿ: ${note}`],
  [/^(\d+)\. Enter UPI ID: (.*)$/, (step, id) => `${step}. UPI ID ನಮೂದಿಸಿ: ${id}`],
  [/^Hello KrishiCart, I want to know more about (.+)\.$/, (name) => `ನಮಸ್ಕಾರ KrishiCart, ${kannada(name)} ಬಗ್ಗೆ ಹೆಚ್ಚಿನ ಮಾಹಿತಿ ಬೇಕು.`],
  [/^Hello KrishiCart, I need help\.$/, () => 'ನಮಸ್ಕಾರ KrishiCart, ನನಗೆ ಸಹಾಯ ಬೇಕು.'],
];

const cache = new Map<string, string>();
const CACHE_LIMIT = 2000;

function lookUp(text: string): string {
  const exact = KANNADA[text];
  if (exact) return exact;

  // The same wording with its numbers taken out, then put back in order
  const numbers = text.match(NUMBER) ?? [];
  if (numbers.length > 0) {
    const wording = KANNADA[text.replace(NUMBER, '~')];
    if (wording) {
      let next = 0;
      return wording.replace(/~/g, () => numbers[next++] ?? '');
    }
  }

  if (/\d/.test(text) && DATE.test(text)) return text.replace(/[A-Za-z]{3,}/g, (word) => KANNADA_DATE_WORDS[word] ?? KANNADA_DATE_WORDS[word.slice(0, 3)] ?? word);

  for (const [pattern, build] of PATTERNS) {
    const match = text.match(pattern);
    if (match) return build(...match.slice(1));
  }

  // Details joined with dots, e.g. "2 items · Cash on Delivery": each on its own
  if (text.includes(' · ')) return text.split(' · ').map(kannada).join(' · ');
  return text;
}

// Text without a Kannada wording comes back unchanged; spaces around it are kept
function kannada(text: string): string {
  const known = cache.get(text);
  if (known !== undefined) return known;
  const words = text.trim();
  const result = words && /[A-Za-z]/.test(words) ? text.replace(words, () => lookUp(words)) : text;
  // Countdowns and typed searches would otherwise grow it forever
  if (cache.size >= CACHE_LIMIT) cache.clear();
  cache.set(text, result);
  return result;
}

export function translate(text: string, language: Language): string {
  return language === 'kn' ? kannada(text) : text;
}

// A product's or category's name in both languages, so either one can be typed into search
export function searchable(name: string): string {
  return `${name} ${kannada(name)}`;
}
