const items = (count: number) => `${count} ${count === 1 ? 'item' : 'items'}`;

// Everything the Assistant says, kept short so buying stays quick. It listens and speaks in English only, whatever
// language the app is in
export const PHRASES = {
  greeting: 'Welcome, dear customer. Which material do you need?',
  again: 'I did not get that. Say a material, like cement.',
  // Said when the customer asks the Assistant to wait
  waiting: 'Take your time. Say continue when you are ready.',
  blocked: 'The microphone is not available. Please type your command.',
  failed: 'I cannot hear you right now. Please type your command.',
  notFound: (spoken: string) => `${spoken} is not in the shop.`,
  which: (spoken: string) => `Which ${spoken}? Say a number.`,
  whichFirst: 'Which material do you need?',
  nextProduct: 'Tell me the next material.',
  howMany: 'How many?',
  // After a material without a quantity
  howManyOf: (name: string, price: string) => `${name}, ${price}. How many?`,
  showing: (name: string, price: string, discount: number) => `${name}, ${price}${discount > 0 ? `, ${discount}% off` : ''}. Say buy, or how many.`,
  accepted: (count: number, total: string) => `Quest accepted. ${items(count)}, ${total}.`,
  added: (count: number, total: string, saved: string | null) => `Added. ${items(count)}, ${total}.${saved ? ` You save ${saved}.` : ''} Next material, or check out?`,
  // Shown when the window opens again after adding by hand
  soFar: (count: number, total: string) => `${items(count)}, ${total}. Next material, or check out?`,
  updated: (name: string, quantity: number) => `${name}, now ${quantity}.`,
  removed: (name: string) => `${name} removed.`,
  notInCart: (name: string) => `${name} is not in your cart.`,
  cart: (count: number, total: string) => `${items(count)}, ${total}. Say checkout to continue.`,
  cartEmpty: 'Your quest list is empty. What do you need?',
  coupon: (code: string) => `Coupon ${code} applied.`,
  noCoupon: 'That coupon is only for your first order.',
  // Said one after another while it goes through checkout as the small symbol
  ordering: (list: string, total: string) => `You are ordering ${list}. The items come to ${total}.`,
  // The PIN code digit by digit, or it is read as a number in the hundred thousands
  deliverTo: (name: string, address: string, pinCode: string) => `It will be delivered to ${name}, ${address}, PIN code ${pinCode.split('').join(' ')}.`,
  addressMissing: 'Your delivery address is incomplete. Please fill it in.',
  payment: (total: string) => `You pay ${total}. Now choose how to pay, and place your order.`,
  opened: 'Opened. What next?',
  back: 'Went back. What next?',
  noBack: 'This is the first page. What do you need?',
  help: 'Say a material, like cement, and I will ask how many. You can also say it all at once, like two cement and one drip kit. Then say check out. You can also say make cement five, remove cement, go back, wait, or stop.',
  bye: 'Assistant closed.',
};

// Indian English, for both the recogniser and the voice
export const SPEECH_LANGUAGE = 'en-IN';

// Voices read "₹355" badly, so it is spoken as "355 rupees"; "10%" likewise
export const spokenForm = (text: string) => text.replace(/(\d)%/g, '$1 percent').replace(/₹([\d,.]*\d)/g, (_, amount: string) => `${amount.replace(/,/g, '')} rupees`);
