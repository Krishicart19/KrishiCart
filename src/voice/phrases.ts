const items = (count: number) => `${count} ${count === 1 ? 'item' : 'items'}`;

// Everything the Assistant says, kept short so buying stays quick. It listens and speaks in English only, whatever
// language the app is in
export const PHRASES = {
  greeting: 'Welcome, dear customer. Tell me everything you need.',
  again: 'Command not recognized. Say, buy two cement and one drip kit.',
  // Said when the customer asks the Assistant to wait
  waiting: 'Take your time. Say continue when you are ready.',
  blocked: 'The microphone is not available. Please type your command.',
  failed: 'I cannot hear you right now. Please type your command.',
  notFound: (spoken: string) => `${spoken} is not in the shop.`,
  which: (spoken: string) => `Which ${spoken}? Say a number.`,
  whichFirst: 'State the products you need.',
  nextProduct: 'Tell me the next product.',
  howMany: 'How many?',
  showing: (name: string, price: string, discount: number) => `${name}, ${price}${discount > 0 ? `, ${discount}% off` : ''}. Say buy, or how many.`,
  accepted: (count: number, total: string) => `Quest accepted. ${items(count)}, ${total}.`,
  added: (count: number, total: string, saved: string | null) => `Added. ${items(count)}, ${total}.${saved ? ` You save ${saved}.` : ''} Anything else?`,
  // Shown when the window opens again after adding by hand
  soFar: (count: number, total: string) => `${items(count)}, ${total}. Anything else?`,
  updated: (name: string, quantity: number) => `${name}, now ${quantity}.`,
  removed: (name: string) => `${name} removed.`,
  notInCart: (name: string) => `${name} is not in your cart.`,
  cart: (count: number, total: string) => `${items(count)}, ${total}. Say checkout to continue.`,
  cartEmpty: 'Your quest list is empty. What do you need?',
  coupon: (code: string) => `Coupon ${code} applied.`,
  noCoupon: 'That coupon is only for your first order.',
  signIn: 'Sign in to continue. I will wait.',
  address: 'Checking your order and saved address.',
  addressMissing: 'Your delivery address is incomplete. Please fill it in.',
  payment: (total: string) => `Quest complete. You pay ${total}. The payment is yours to make.`,
  opened: 'Opened. What next?',
  back: 'Went back. What next?',
  noBack: 'This is the first page. What do you need?',
  help: 'Say many products at once, like two cement, one drip kit and five LED bulbs. Add as many as you like, then say checkout. You can also say make cement five, remove cement, go back, wait, or stop.',
  bye: 'Assistant closed.',
};

// Indian English, for both the recogniser and the voice
export const SPEECH_LANGUAGE = 'en-IN';

// Voices read "₹355" badly, so it is spoken as "355 rupees"; "10%" likewise
export const spokenForm = (text: string) => text.replace(/(\d)%/g, '$1 percent').replace(/₹([\d,.]*\d)/g, (_, amount: string) => `${amount.replace(/,/g, '')} rupees`);
