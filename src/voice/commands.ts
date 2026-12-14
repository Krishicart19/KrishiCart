import { Category, Product } from '../types/catalog';

// Works out what a spoken (or typed) sentence asks for, in English, and which products it means.
// Everything happens on the device by matching words against the catalogue; no AI service is called.

export type Wanted = {
  // The customer's own words for the product, for "I could not find ..."
  spoken: string;
  quantity: number;
  // Whether the customer said how many; otherwise the quantity is just 1 and they are asked
  counted: boolean;
  // Best matches; more than one when the words fit several products equally well
  matches: Product[];
};

export type Command =
  // "buy" goes on to checkout afterwards, "add" waits for more products. An empty list means "it": the product on screen
  // or just mentioned
  | { type: 'buy' | 'add' | 'set' | 'show' | 'remove'; items: Wanted[] }
  | { type: 'cart' | 'checkout' | 'orders' | 'home' | 'coupon' | 'help' | 'back' | 'stop' | 'yes' | 'no' | 'unknown' };

const MAX_QUANTITY = 1000;
const MAX_MATCHES = 5;

const VERBS: [Command['type'], string[]][] = [
  ['stop', ['stop', 'cancel', 'close', 'exit', 'quit']],
  ['remove', ['remove', 'delete']],
  ['add', ['add', 'put']],
  ['set', ['make', 'change', 'update']],
  ['checkout', ['checkout', 'pay', 'payment', 'proceed', 'done', 'finish', 'finished', 'enough']],
  ['buy', ['buy', 'order', 'purchase', 'get', 'need', 'want', 'book', 'bring']],
  ['yes', ['yes', 'ok', 'okay', 'confirm', 'sure']],
  ['show', ['show', 'open', 'search', 'find', 'see', 'view']],
];
const CHECKOUT_WORDS = VERBS.find(([type]) => type === 'checkout')![1];
const PLACES: [Command['type'], string[]][] = [
  ['coupon', ['coupon', 'welcome50', 'discount']],
  ['orders', ['orders']],
  ['cart', ['cart', 'basket', 'total', 'bill']],
  ['home', ['home']],
  ['help', ['help']],
  ['no', ['no', 'not', 'dont', 'nothing']],
  // Last, so "go back to the cart" is about the cart
  ['back', ['back', 'previous']],
];
const FILLERS = new Set(('a an the some of to in into on for from my me i we us you please can could would like will just now it this that these those them '
  + 'hey hi hello system assistant krishi krishicart product products item items with more also then want go do is are place apply use your page screen take '
  + 'give send am thank thanks lets let what whats which there any have has got how know tell about only kindly today tomorrow sir madam brother '
  + 'bag bags pack packs packet packets piece pieces pcs box boxes unit units set number quantity').split(' '));
const JOINERS = new Set(['and', 'plus']);
// A number in front of one of these is the product's size ("50 kg cement"), not how many to buy
const MEASURES = new Set('kg kgs kilo kilos kilogram kilograms g gm gms gram grams l ltr litre litres liter liters ml mm cm inch inches ft feet foot m meter metre meters metres hp w watt watts volt volts percent rupees'.split(' '));

const NUMBERS: Record<string, number> = {
  one: 1, two: 2, three: 3, four: 4, five: 5, six: 6, seven: 7, eight: 8, nine: 9, ten: 10, eleven: 11, twelve: 12, dozen: 12,
  thirteen: 13, fourteen: 14, fifteen: 15, sixteen: 16, seventeen: 17, eighteen: 18, nineteen: 19,
  twenty: 20, thirty: 30, forty: 40, fourty: 40, fifty: 50, sixty: 60, seventy: 70, eighty: 80, ninety: 90,
  hundred: 100, thousand: 1000, couple: 2,
};
const MULTIPLIERS = new Set(['dozen', 'hundred', 'thousand']);
const ORDINALS: Record<string, number> = {
  first: 1, second: 2, third: 3, fourth: 4, fifth: 5,
};

// What speech recognition tends to write instead of shop words
const MISHEARD: [RegExp, string][] = [
  // "Wait, add two cement" is just the command; a "wait" by itself is handled by asksToWait
  [/^(?:(?:ok|okay|no|please)[ ,.]+)?(?:wait|hold on|hang on)[ ,.!]+(?=\w)/, ''],
  [/^(?:by|bye|bi|buying)\b/, 'buy'],
  [/^bio[ -]?(?=\w)/, 'buy '],
  [/\bcheck(?:ing)? out\b/g, 'checkout'],
  // "no more cement" takes it out; "no more" alone is below
  [/^no more (?:products?|items?|things?|thanks?|thank you|please)\b.*/, 'done'],
  [/^no more (?=[a-z])/, 'remove '],
  // Ways to say the list is complete
  [/\b(?:no,? )?(?:that['’]?s|that is) (?:all|it|enough|everything)\b|\b(?:nothing|no) (?:else|more)\b|\bi(?: am|['’]?m) (?:done|finished)\b/g, 'done'],
  // Questions about a product show it with its price
  [/\b(?:do|did) you (?:have|sell|keep|stock)\b|\bhave you got\b|\b(?:is|are) there\b|\b(?:looking|searching) for\b|\bhow much\b|\b(?:price|cost|rate)s?\b/g, 'show'],
  [/\bwhere(?: is|['’]?s| are) my orders?\b|\btrack(?: my| the)? orders?\b|\border status\b/g, 'orders'],
  [/\b(?:take|leave) (?:out|off)\b|\bremoval\b/g, 'remove'],
  // "Paint for my house" is about the paint
  [/(\w) for (?:the |my |our )?(?:walls?|house|home|roof|floor|farm|field|garden|kitchen|bathroom)\b/g, '$1'],
  [/\b(show|see|view|open|sure) (my|the) (?:god|card|cut|kart)\b/g, 'show $2 cart'],
  [/\b(?:lead|let['’]?s|let|lit|l e d|l\.e\.d\.?)(?= (?:bulb|light|panel|lamp))/g, 'led'],
  [/\bsome (?:end|meant)\b|\b(?:simmons?|siemens?|seamen|seaman|semen|cemen)\b/g, 'cement'],
  [/\b(?:name|mean) (?:cake|gate)\b/g, 'neem cake'],
  [/\bwhat a tank/g, 'water tank'],
  [/\b[au]ltra[ -]?te\w*ment\b/g, 'ultratech cement'],
  [/\b[au]ltra[ -]?(?:te\w*|tack|deck|take)\b/g, 'ultratech'],
  [/\bc\.? ?p\.? ?v\.? ?c\b/g, 'cpvc'],
  [/\ba\.? ?p\.? ?v\.? ?c\b/g, 'apvc'],
  [/\bp\.? ?v\.? ?c\b/g, 'pvc'],
  [/\b[bp][bv]c\b/g, 'pvc'],
  [/\bpvc (?:vibe|bipe|bite)\b/g, 'pvc pipe'],
  [/\bm\.? ?d\.? ?f\b/g, 'mdf'],
  [/\bwater proof/g, 'waterproof'],
  // What customers call things, in the words of the catalogue
  [/\b(?:electric|electrical|house) (?:wires?|cables?)\b|\bcables?\b/g, 'wire'],
  [/\bwater motors?\b/g, 'motor'],
  [/\b(?:bore ?well|bore) (?:pump|motor)s?\b|\bbore ?well\b/g, 'submersible pump'],
  [/\bspray(?:ing)? (?:machine|pump)s?\b/g, 'sprayer'],
  [/\btube ?lights?\b/g, 'led light'],
  [/\b(?:bath(?:room)? |water )?taps?\b/g, 'faucet'],
  [/\bsinks?\b/g, 'wash basin'],
  [/\b(?:glue|gum|fevicol)\b/g, 'adhesive'],
  [/\bmanure\b/g, 'compost'],
  [/\bmirchi\b/g, 'chilli'],
  [/\b(?:leakage|leaking|leak)s?\b/g, 'waterproofing'],
];
// Say nothing about what a product is, so "sewing kit" doesn't find every kit in the shop
const VAGUE = new Set(['kit', 'set', 'pack', 'system', 'bundle', 'fittings']);

const isOneOf = (word: string, list: string[]) => list.includes(word);

// Lower-case words without punctuation
function wordsOf(text: string): string[] {
  const corrected = MISHEARD.reduce((sentence, [heard, meant]) => sentence.replace(heard, meant), text.toLowerCase().trim());
  return joinNumbers(corrected
    .replace(/['’]/g, '')
    .replace(/(\d),(\d{3})/g, '$1$2')
    // "25kg" into "25 kg"; "welcome50" stays whole
    .replace(/(^|\s)(\d+(?:\.\d+)?)([a-z])/g, '$1$2 $3')
    .split(/[^a-z0-9.]+/)
    .map((word) => word.replace(/^\.+|\.+$/g, ''))
    .filter(Boolean));
}

// Numbers of several words into one: "twenty five" into 25, "one hundred and twenty" into 120, "half a dozen" into 6
function joinNumbers(words: string[]): string[] {
  const joined: string[] = [];
  for (let at = 0; at < words.length; at++) {
    if (words[at] === 'half' && (words[at + 1] === 'dozen' || (words[at + 1] === 'a' && words[at + 2] === 'dozen'))) {
      joined.push('6');
      at += words[at + 1] === 'a' ? 2 : 1;
      continue;
    }
    let number = numberIn(words[at]);
    if (number === null) {
      joined.push(words[at]);
      continue;
    }
    // A number below a hundred from `from` on, and the position of its last word
    const small = (from: number): [number, number] | null => {
      const tens = numberIn(words[from] ?? '');
      if (tens === null || tens >= 100 || MULTIPLIERS.has(words[from])) return null;
      const ones = NUMBERS[words[from + 1]];
      return words[from] in NUMBERS && tens >= 20 && tens % 10 === 0 && ones < 10 ? [tens + ones, from + 1] : [tens, from];
    };
    const start = small(at);
    if (start) [number, at] = start;
    let large = words[at] === 'hundred' || words[at] === 'thousand';
    while (MULTIPLIERS.has(words[at + 1])) {
      at += 1;
      number *= NUMBERS[words[at]];
      large = words[at] !== 'dozen';
    }
    const rest = large ? small(words[at + 1] === 'and' ? at + 2 : at + 1) : null;
    if (rest) {
      number += rest[0];
      at = rest[1];
    }
    joined.push(String(number));
  }
  return joined;
}

const numberIn = (word: string): number | null => (/^\d+$/.test(word) ? Number(word) : NUMBERS[word] ?? null);
const singular = (word: string) => (word.length > 3 && /[^s]s$/.test(word) ? word.slice(0, -1) : word);

// How many letters differ, giving up beyond `limit`; forgives small mishearings such as "ultratec"
function differsBy(a: string, b: string, limit: number): number {
  if (Math.abs(a.length - b.length) > limit) return limit + 1;
  let row = Array.from({ length: b.length + 1 }, (_, index) => index);
  for (let i = 1; i <= a.length; i++) {
    const next = [i];
    for (let j = 1; j <= b.length; j++) next[j] = Math.min(row[j] + 1, next[j - 1] + 1, row[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
    row = next;
  }
  return row[b.length];
}

// How a word sounds: its consonants, with those that are easily confused (p and b, t and d, k and g) taken as one.
// "Blywood" and "plywood" sound the same, as do "bent" and "paint"
function soundOf(word: string): string {
  return singular(word)
    .replace(/[cs]h|j/g, 'J').replace(/c(?=[eiy])/g, 's').replace(/ck|[cgq]/g, 'k').replace(/x/g, 'ks')
    .replace(/ph|[bfv]/g, 'p').replace(/d/g, 't').replace(/z/g, 's')
    .replace(/[aeiouyh]/g, '')
    .replace(/(.)\1+/g, '$1');
}

// 1 for the same word, less for a near match, 0 for a different one
function likeness(spoken: string, known: string): number {
  const a = singular(spoken);
  const b = singular(known);
  if (a === b) return 1;
  // "Paint" and "painting", but not "water" and "waterproofing"
  if (a.length >= 4 && b.length >= 4 && Math.abs(a.length - b.length) <= 4 && (a.startsWith(b) || b.startsWith(a))) return 0.95;
  // The first letter has to agree, or "rocket" would find sockets
  if (a[0] !== b[0]) return 0;
  const limit = a.length >= 8 ? 2 : a.length >= 5 ? 1 : 0;
  return limit > 0 && differsBy(a, b, limit) <= limit ? 0.75 : 0;
}

const best = (spoken: string, known: string[]) => known.reduce((top, word) => Math.max(top, likeness(spoken, word)), 0);

// Replaces words the shop doesn't know with ones of its own that sound the same
function bySound(words: string[], products: Product[], categories: Category[]): string[] {
  const known = [...new Set([...products, ...categories].flatMap(({ name }) => wordsOf(name)))];
  return words.map((word) => {
    const sound = soundOf(word);
    if (word.length < 3 || sound.length < 3 || best(word, known) > 0) return word;
    return known.find((other) => soundOf(other) === sound) ?? word;
  });
}

type Scored = { product: Product; fit: number; score: number };

// Every product with how well the words fit it, best first; 1 means each word was found. A word may also match the
// product's category, which counts almost as much, so a general word such as "paint" or "fertilizer" finds everything of that kind
function score(words: string[], products: Product[], categories: Category[]): Scored[] {
  const categoryWords = new Map(categories.map((category) => [category.id, wordsOf(category.name)]));
  return products.map((product) => {
    const name = wordsOf(product.name);
    const category = categoryWords.get(product.categoryId) ?? [];
    const fit = words.reduce((sum, word) => sum + Math.max(best(word, name), best(word, category) * 0.97), 0) / words.length;
    // The whole name was said
    const complete = name.every((word) => best(word, words) > 0);
    return { product, fit, score: fit + (complete ? 0.1 : 0) };
  }).sort((a, b) => b.score - a.score);
}

export function findProducts(words: string[], products: Product[], categories: Category[]): Product[] {
  if (words.length === 0) return [];
  const scored = score(words, products, categories).filter((entry) => entry.score >= 0.55);
  if (scored.length === 0) return [];
  return scored.filter((entry) => entry.score > scored[0].score - 0.1).slice(0, MAX_MATCHES).map(({ product }) => product);
}

// "cement paint drip kit", said without "and" or numbers, into one group of words per product. Only splits when the words
// don't fit one product together but every group clearly does. A lone word has to be what the product is ("cement"),
// not just describe it ("white")
function splitProducts(words: string[], products: Product[], categories: Category[]): string[][] {
  if (words.length < 2 || words.length > 14 || products.length === 0) return [words];
  if (score(words, products, categories)[0].fit >= 0.9) return [words];
  const categoryWords = categories.flatMap((category) => wordsOf(category.name));
  const kinds = [...products.map((product) => wordsOf(product.name).at(-1) ?? ''), ...categoryWords];
  const fits = (group: string[]) => (group.length > 1 || best(group[0], kinds) >= 0.95) && score(group, products, categories)[0].fit >= 0.9;
  // The fewest groups covering the words from each position on; null where there is no way
  const ways: (string[][] | null)[] = Array(words.length + 1).fill(null);
  ways[words.length] = [];
  for (let start = words.length - 1; start >= 0; start--) {
    for (let end = words.length; end > start; end--) {
      const rest = ways[end];
      const group = words.slice(start, end);
      const known = ways[start];
      if (rest && (!known || rest.length + 1 < known.length) && fits(group)) ways[start] = [group, ...rest];
    }
  }
  return ways[0] ?? [words];
}

// "two cement and one drip kit" into one entry per product
function readItems(words: string[], products: Product[], categories: Category[]): Wanted[] {
  const items: { words: string[]; quantity: number | null }[] = [{ words: [], quantity: null }];
  words.forEach((word, index) => {
    const current = items[items.length - 1];
    if (JOINERS.has(word)) {
      items.push({ words: [], quantity: null });
      return;
    }
    // "a pump and a basin", or "... kit a basin": "a" before a product is one of it
    const number = word === 'a' || word === 'an' ? 1 : numberIn(word);
    if (number !== null) {
      if (MEASURES.has(words[index + 1])) return;
      // "... cement two drip kit": a number after a product's name starts the next product, unless nothing follows it
      const moreFollows = words.slice(index + 1).some((later) => !JOINERS.has(later) && !FILLERS.has(later) && numberIn(later) === null);
      if (current.words.length > 0 && moreFollows) items.push({ words: [], quantity: number });
      else current.quantity = number;
      return;
    }
    if (!FILLERS.has(word) && !MEASURES.has(word) && !/^[\d.]+$/.test(word)) current.words.push(word);
  });
  const toWanted = ({ words: said, quantity }: typeof items[number]): Wanted => {
    const { matches, guessed } = matchesFor(said, products, categories);
    return {
      spoken: said.join(' '),
      quantity: Math.min(MAX_QUANTITY, Math.max(1, quantity ?? 1)),
      // A single guessed product doesn't go straight into the cart: being asked how many tells the customer what it is
      counted: quantity !== null && !(guessed && matches.length === 1),
      matches,
    };
  };
  return items
    .filter((item) => item.words.length > 0)
    .flatMap((item) => splitProducts(item.words, products, categories).map((group, index) => ({ words: group, quantity: index === 0 ? item.quantity : null })))
    .map(toWanted);
}

// The products some words mean. When nothing fits them as they are, tries words that sound the same, and then only the last
// word, which says what the thing is: "birla cement" is a cement, but a "cement mixer" is not. `guessed` tells of such a match
function matchesFor(said: string[], products: Product[], categories: Category[]): { matches: Product[]; guessed: boolean } {
  const matches = findProducts(said, products, categories);
  if (matches.length > 0) return { matches, guessed: false };
  const sounding = bySound(said, products, categories);
  const alike = findProducts(sounding, products, categories);
  if (alike.length > 0) return { matches: alike, guessed: true };
  const last = said[said.length - 1];
  const kinds = [...products, ...categories].map(({ name }) => wordsOf(name).at(-1) ?? '').filter((word) => !VAGUE.has(word));
  if (said.length > 3 || said.length < 2 || best(last, kinds) < 0.95) return { matches: [], guessed: false };
  return { matches: findProducts([last], products, categories), guessed: true };
}

export function understand(text: string, products: Product[], categories: Category[]): Command {
  let words = wordsOf(text);
  // "buy to cement": speech recognition often hears "two" as "to"
  words = words.map((word, index) => ((word === 'to' || word === 'too') && ['buy', 'order', 'add', 'get'].includes(words[index - 1]) && words.length > index + 1 ? 'two' : word));

  const places = PLACES.filter(([, list]) => words.some((word) => isOneOf(word, list))).map(([type]) => type);
  const known = [...VERBS, ...PLACES].flatMap(([, list]) => list);
  const verb = VERBS.find(([, list]) => words.some((word) => isOneOf(word, list) && !(places.includes('orders') && isOneOf(word, PLACES[1][1]))))?.[0];

  if (verb === 'stop') return { type: 'stop' };
  const items = readItems(words.filter((word) => !isOneOf(word, known)), products, categories);
  const named = items.filter((item) => item.matches.length > 0);
  if (places.includes('no') && named.length > 0) {
    const refuses = words.includes('dont') || words.includes('not');
    // "I don't want cement" takes it out
    if (refuses && (words.includes('want') || words.includes('need'))) return { type: 'remove', items: named };
    // "No, I want paint" is about the paint. "No cement" could mean either, so the customer is asked again
    if (refuses || words[0] !== 'no' || !verb) return { type: 'unknown' };
  } else if (places.includes('no')) {
    if (!words.some((word) => isOneOf(word, CHECKOUT_WORDS))) return { type: 'no' };
    // "No, check out" goes to checkout; "don't check out" must not
    return { type: words.includes('dont') || words.includes('not') ? 'unknown' : 'checkout' };
  }

  if (items.length > 0) {
    if (verb === 'remove' || verb === 'add' || verb === 'set' || verb === 'show') return { type: verb, items };
    // "cement, then checkout" goes all the way; "buy cement" adds it and leaves room for more
    if (words.some((word) => isOneOf(word, CHECKOUT_WORDS))) return { type: 'buy', items };
    if (verb === 'buy' || verb === 'yes') return { type: 'add', items };
    if (!items.some((item) => item.matches.length > 0)) return { type: 'unknown' };
    // Materials without a verb ("cement", "two cement, one drip kit") go into the cart
    return { type: verb ? 'show' : 'add', items };
  }

  // "add it to the cart" is about the product; "show the cart" and "cart" are about the cart
  if (verb === 'add' || verb === 'remove' || verb === 'set') return { type: verb, items: [] };
  if (verb === 'checkout' || (verb === 'buy' && /\bplace\b/.test(words.join(' ')))) return { type: 'checkout' };
  if (places.length > 0) return { type: places[0] } as Command;
  if (verb === 'buy') return { type: 'buy', items: [] };
  if (verb === 'yes') return { type: 'yes' };
  return { type: 'unknown' };
}

const LENGTH_OF_TIME = String.raw`(?:(?:a|an|one|two|five|ten|some|\d+) )?(?:more )?(?:minutes?|moments?|seconds?|secs?|while|bit|time)\b`;
const WAIT = new RegExp(String.raw`\b(?:wait(?:ing)?|hold on|hang on|pause)\b(?: (?:for )?${LENGTH_OF_TIME})?`, 'g');
// "One minute" alone also means wait, but only as a whole sentence: "a second drip kit" is a product
const MOMENT = new RegExp(String.raw`^(?:(?:ok|okay|no|please|just|give me) )*${LENGTH_OF_TIME}(?: please)?$`);
const CONTINUE = /^(?:(?:ok|okay|yes|now|please|hey|system|assistant|lets|i am|im|we are|were) )*(?:continue|resume|ready|carry on|go on|go ahead|start)\b ?(.*)$|^(?:ok |okay )?(?:i am|im|we are|were) back\b ?(.*)$/;
const plain = (text: string) => text.toLowerCase().replace(/['’]/g, '').replace(/[^a-z0-9]+/g, ' ').trim();

// Whether a sentence asks for something by itself, rather than being talk around a "wait" such as "let me ask my wife"
function asksForSomething(text: string, products: Product[], categories: Category[]): boolean {
  const command = understand(text, products, categories);
  if ('items' in command) return command.items.some((item) => item.matches.length > 0);
  return !['unknown', 'yes', 'no'].includes(command.type);
}

// True for "wait", "hold on", "please wait, let me ask my wife". Not for "wait, add two cement", which is a command
export function asksToWait(text: string, products: Product[], categories: Category[]): boolean {
  const sentence = plain(text);
  // "Weight" is how speech recognition sometimes writes a lone "wait"
  if (MOMENT.test(sentence) || /^(?:please )?weight(?: please)?$/.test(sentence)) return true;
  const rest = sentence.replace(WAIT, ' ').trim();
  return rest !== sentence && !asksForSomething(rest, products, categories);
}

// While waiting, the customer may be talking to someone else, so only "continue", "check out" or "stop"
// counts. Gives the command said along with it ("continue, add two cement"), an empty text for "continue" alone, and null
// for everything else
export function continuesWith(text: string, products: Product[], categories: Category[]): string | null {
  const sentence = plain(text);
  if (/^(?:please )?(?:stop|cancel|close|exit|quit)(?: please)?$/.test(sentence)) return 'stop';
  if (/^(?:(?:ok|okay|yes|please|now|lets|go to|proceed to) )*check(?:ing)? ?out(?: please| now)*$/.test(sentence)) return 'checkout';
  const match = CONTINUE.exec(sentence);
  if (!match) return null;
  const rest = match[1] ?? match[2] ?? '';
  return asksForSomething(rest, products, categories) ? rest : '';
}

// How many, when a sentence is about "it": "buy two", "add five of them". Null when no number was said
export function quantityIn(text: string): number | null {
  const words = wordsOf(text);
  const index = words.findIndex((word, at) => numberIn(word) !== null && !MEASURES.has(words[at + 1]));
  return index < 0 ? null : Math.min(MAX_QUANTITY, Math.max(1, numberIn(words[index])!));
}

// Which of the listed products an answer means: "the second one", "one and three", "both", or words from a name.
// Empty when it can't be told
export function choose(text: string, options: Product[], categories: Category[]): Product[] {
  const words = wordsOf(text);
  if (words.some((word) => word === 'both' || word === 'all')) return options;
  const ordinals = words.map((word) => ORDINALS[word]).filter((position) => position !== undefined);
  // "the second one" is about second, not one
  const positions = ordinals.length > 0 ? ordinals : words.map((word) => (word === 'to' || word === 'too' ? 2 : numberIn(word))).filter((number) => number !== null);
  if (positions.length > 0) return [...new Set(positions)].map((position) => options[position - 1]).filter(Boolean);
  const said = words.filter((word) => !FILLERS.has(word) && !VERBS.some(([, list]) => isOneOf(word, list)));
  const matches = findProducts(said, options, categories);
  return matches.length === 1 ? matches : [];
}
