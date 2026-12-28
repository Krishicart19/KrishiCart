import { Linking } from 'react-native';
import { translateNow } from '../i18n/LanguageContext';

// The shop's 10-digit mobile number, used for both WhatsApp and calls, e.g. '9876543210'.
// While it is empty the WhatsApp and Call buttons stay hidden everywhere
export const SHOP_PHONE: string = '8970593947';

export const hasShopPhone = /^\d{10}$/.test(SHOP_PHONE);

// Opens a chat with the shop, with a first message filled in; about a product when one is given
export function chatWithShop(productName?: string) {
  openChat(productName
    ? `Hello KrishiCart, I want to know more about ${productName}.`
    : 'Hello KrishiCart, I need help.');
}

export function askShopForPassword() {
  openChat('Hello KrishiCart, I forgot my password. Please help me reset it.');
}

function openChat(text: string) {
  const message = translateNow(text);
  Linking.openURL(`https://wa.me/91${SHOP_PHONE}?text=${encodeURIComponent(message)}`).catch(() => {});
}

export function callShop() {
  Linking.openURL(`tel:+91${SHOP_PHONE}`).catch(() => {});
}
