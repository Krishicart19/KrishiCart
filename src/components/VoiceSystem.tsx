import { useEffect, useRef, useState } from 'react';
import type { ComponentRef, ReactNode, RefObject } from 'react';
import { Animated, AppState, Easing, Image, KeyboardAvoidingView, Platform, Pressable, ScrollView, StyleSheet, Text, TextInput, useWindowDimensions, View, ViewStyle } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { AssistantSymbol } from './AssistantSymbol';
import { PageBlur } from './PageBlur';
import { FONT_FAMILY } from './Typography';
import { FIRST_ORDER_COUPON } from '../config/coupons';
import { useCoupon } from '../context/CouponContext';
import type { CartItem, Category, Product } from '../types/catalog';
import { sellingPrice } from '../utils/pricing';
import { asksToWait, choose, continuesWith, quantityIn, understand, Wanted } from '../voice/commands';
import { PHRASES, SPEECH_LANGUAGE, spokenForm } from '../voice/phrases';
import { canListen, listen, prepareToListen } from '../voice/recognizer';
import type { Heard } from '../voice/recognizer.types';
import { chime, speak } from '../voice/speaker';

// The cold blue light of the System
const ICE = '#EAF7FF';
const CYAN = '#5FD0FF';
const CYAN_SOFT = 'rgba(95, 208, 255, 0.4)';
const DEEP = '#04122B';
const useNativeDriver = Platform.OS !== 'web';

// Where checkout stopped: ready to pay, an address to complete, or left by the customer (null)
export type CheckoutOutcome = { at: 'payment'; toPay: number } | { at: 'address' } | null;

// A checkout page the Assistant has reached and tells the customer about before going on
export type CheckoutStep = { at: 'review' } | { at: 'address'; name: string; address: string; pinCode: string } | { at: 'payment'; toPay: number };

type VoiceActions = {
  showProduct: (product: Product) => void;
  addProduct: (product: Product, quantity: number) => void;
  // 0 takes the product out of the cart
  setQuantity: (product: Product, quantity: number) => void;
  openCart: () => void;
  goTo: (tab: 'home' | 'categories' | 'orders') => void;
  // False when there is no earlier screen
  goBack: () => boolean;
  // Goes through checkout up to the payment method, waiting on each page until `tell` is done with it
  startCheckout: (tell: (step: CheckoutStep) => Promise<void>) => Promise<CheckoutOutcome>;
};

type VoiceSystemProps = {
  products: Product[];
  categories: Category[];
  cart: CartItem[];
  productOnScreen: Product | null;
  // Shrunk: only the app's blinking symbol is shown, and the microphone is off until that is tapped. It is silent then too,
  // except while it goes through checkout
  small: boolean;
  // The page behind the window, and whether to blur it
  page: RefObject<ComponentRef<typeof View> | null>;
  blurPage: boolean;
  // The window opens below the page's top bar
  topBarHeight: number;
  onSmallChange: (small: boolean) => void;
  // The window's back button
  onBack: () => void;
  actions: VoiceActions;
  onClose: () => void;
};

type Status = 'speaking' | 'listening' | 'waiting' | 'working' | 'paused';
const STATUS_TEXT: Record<Status, string> = { speaking: 'Speaking', listening: 'Listening, speak now', waiting: 'Waiting, say continue', working: 'Analyzing...', paused: 'Standby' };
const STEPS = ['Product', 'Cart', 'Address', 'Payment'];
// Recognition may fail this many times in a row, e.g. on a weak connection, before the customer is asked to type
const MAX_FAILURES = 3;

// Thrown inside the conversation once the window has closed, so nothing after that point runs
class ConversationOver extends Error {}

const rupees = (amount: number) => `₹${amount.toLocaleString('en-IN')}`;
const countOf = (cart: CartItem[]) => cart.reduce((sum, item) => sum + item.quantity, 0);
const totalOf = (cart: CartItem[]) => cart.reduce((sum, item) => sum + item.quantity * sellingPrice(item), 0);
const savedOn = (cart: CartItem[]) => cart.reduce((sum, item) => sum + item.quantity * (item.price - sellingPrice(item)), 0);

// "2 White Cement, 1 Drip Kit and 3 more products": a long order isn't read out to the end
const MAX_READ_OUT = 6;
function spokenList(cart: CartItem[]): string {
  const names = cart.map((item) => `${item.quantity} ${item.name}`);
  if (names.length > MAX_READ_OUT) names.splice(MAX_READ_OUT - 1, names.length, `${names.length - MAX_READ_OUT + 1} more products`);
  return names.length === 1 ? names[0] : `${names.slice(0, -1).join(', ')} and ${names[names.length - 1]}`;
}

// A longer sentence that names no product isn't a command
const MAX_COMMAND_WORDS = 8;

// Products whose name or category contains what is typed in the command field
const MAX_FOUND = 40;
function searchProducts(typed: string, products: Product[], categories: Category[]): Product[] {
  const wanted = typed.trim().toLowerCase();
  const kinds = new Set(categories.filter((category) => category.name.toLowerCase().includes(wanted)).map((category) => category.id));
  const byName = products.filter((product) => product.name.toLowerCase().includes(wanted));
  const byKind = products.filter((product) => kinds.has(product.categoryId) && !byName.includes(product));
  return [...byName, ...byKind].slice(0, MAX_FOUND);
}

// The voice assistant: a see-through, glowing "System" window below the top bar of the app, like the ones in fantasy games.
// The customer names products, all at once or one after another, and it fills the cart. Once they say that is all, it goes
// through checkout by itself and stops at the payment method. Choosing how to pay, placing the order and paying are always done by hand.
// It works in English only, so it uses React Native's own Text, which the app's language setting doesn't translate.
export function VoiceSystem(props: VoiceSystemProps) {
  const coupon = useCoupon();
  const [status, setStatus] = useState<Status>('speaking');
  const [reply, setReply] = useState('');
  const [heard, setHeard] = useState('');
  const [options, setOptions] = useState<Product[]>([]);
  const [step, setStep] = useState(-1);
  const [typing, setTyping] = useState(() => !canListen());
  const [typed, setTyped] = useState('');
  const insets = useSafeAreaInsets();
  const { height: screenHeight } = useWindowDimensions();
  // Slides the window along when a page with another top bar opens
  const top = useRef(new Animated.Value(props.topBarHeight)).current;
  useEffect(() => {
    // Moves the layout itself, which the native driver can't do
    Animated.timing(top, { toValue: props.topBarHeight, duration: 250, easing: Easing.out(Easing.quad), useNativeDriver: false }).start();
  }, [top, props.topBarHeight]);
  // How loud the customer is right now, 0 to 1
  const level = useRef(new Animated.Value(0)).current;

  // The conversation is one long-running function, so it reads the newest props from here
  const latest = useRef({ ...props, coupon });
  latest.current = { ...props, coupon };
  // Set while the conversation waits: hands it typed text, or wakes it when the symbol is tapped
  const answerRef = useRef<((text: string) => void) | null>(null);
  const wakeRef = useRef<(() => void) | null>(null);
  // Tapped or typed while the System was still speaking; taken as the next answer
  const queuedRef = useRef<string | null>(null);
  // Tells the conversation that the window shrank or opened again
  const resizedRef = useRef<(() => void) | null>(null);
  useEffect(() => {
    // Falls silent at once when it shrinks, or is opened, in the middle of a sentence
    if (status === 'speaking') wakeRef.current?.();
    resizedRef.current?.();
  }, [props.small]);

  useEffect(() => {
    let alive = true;
    let cancelSound: () => void = () => {};
    let voiceWorks = canListen();
    // What "yes", "buy it" or a bare number would refer to
    let offer: 'product' | 'more' | 'checkout' | null = null;
    let lastProduct: Product | null = null;
    // Whether a request is being carried out, so a question such as "How many?" may be open
    let busy = false;

    const until = async <T,>(promise: Promise<T>): Promise<T> => {
      const value = await promise;
      if (!alive) throw new ConversationOver();
      return value;
    };
    const pause = (ms: number) => until(new Promise<void>((resolve) => { setTimeout(resolve, ms); }));
    const cartSummary = (): [number, string] => [countOf(latest.current.cart), rupees(totalOf(latest.current.cart))];
    const saved = () => (savedOn(latest.current.cart) > 0 ? rupees(savedOn(latest.current.cart)) : null);

    // The last thing said, repeated after a wait so the customer knows where they were
    let lastSaid = '';
    // Only shown. For sounds that may not have been meant for the Assistant, so it doesn't talk to a television or a busy shop
    const show = (text: string) => setReply(lastSaid = text);
    // Says it whether shrunk or not
    const tell = async (text: string) => {
      cancelSound();
      show(text);
      setStatus('speaking');
      const speech = speak(spokenForm(text), SPEECH_LANGUAGE);
      cancelSound = speech.cancel;
      // Tapping the symbol skips to the end of what is being said
      wakeRef.current = speech.cancel;
      await until(speech.done);
      if (wakeRef.current === speech.cancel) wakeRef.current = null;
    };
    const say = async (text: string) => {
      // Shrunk meanwhile: it stays silent, and the text is there when the window opens again
      if (latest.current.small) return show(text);
      await tell(text);
      // Lets the speaker fall silent before the microphone opens, so it doesn't hear itself
      setStatus('working');
      await pause(200);
    };

    // The customer's next sentence, spoken or typed. It listens until there is one, however long that takes. While waiting
    // for "continue", a tap on the symbol also counts, as an empty text. Shrunk, it doesn't listen; opened again it does, and
    // `reopened` says that this ended a wait
    const nextSentence = async (waiting: boolean): Promise<{ text: string; byHand: boolean; reopened?: boolean }> => {
      let failures = 0;
      for (;;) {
        if (latest.current.small) {
          setStatus('paused');
          const before = cartSummary().join();
          while (latest.current.small) await until(new Promise<void>((resolve) => { resizedRef.current = resolve; }));
          voiceWorks = canListen();
          // What was added by hand in the meantime is counted in
          if (!busy && latest.current.cart.length > 0 && cartSummary().join() !== before) {
            lastSaid = PHRASES.soFar(...cartSummary());
            setReply(lastSaid);
            offer = 'more';
          }
          if (waiting) return { text: '', byHand: true, reopened: true };
        }
        if (queuedRef.current !== null) {
          const text = queuedRef.current;
          queuedRef.current = null;
          setHeard(text);
          return { text, byHand: true };
        }
        setHeard('');
        const typedText = new Promise<{ text: string; byHand: true }>((resolve) => { answerRef.current = (text) => resolve({ text, byHand: true }); });
        const woken = new Promise<'woken'>((resolve) => { wakeRef.current = () => resolve('woken'); });
        const resized = new Promise<'resized'>((resolve) => { resizedRef.current = () => resolve('resized'); });
        const paused = !voiceWorks;
        const since = Date.now();
        setStatus(paused ? 'paused' : waiting ? 'waiting' : 'listening');
        const listening = paused ? null : listen(SPEECH_LANGUAGE, {
          onPartial: (text) => { if (alive) setHeard(text); },
          onLevel: (loudness) => Animated.timing(level, { toValue: loudness, duration: 90, useNativeDriver }).start(),
          onFinished: () => {
            if (alive && !waiting) setStatus('working');
          },
        });
        if (listening) cancelSound = listening.cancel;

        // While listening, tapping the symbol does nothing: it is already listening
        const outcome = await until<'woken' | 'resized' | Heard | { text: string; byHand: true }>(
          Promise.race([typedText, resized, ...(listening ? [listening.result] : []), ...(paused || waiting ? [woken] : [])]),
        );
        answerRef.current = null;
        wakeRef.current = null;
        if (outcome === 'resized') {
          listening?.cancel();
        } else if (outcome === 'woken') {
          listening?.cancel();
          failures = 0;
          voiceWorks = canListen();
          if (waiting) return { text: '', byHand: true };
        } else if ('text' in outcome) {
          listening?.cancel();
          setHeard(outcome.text);
          if (!waiting) setStatus('working');
          return { text: outcome.text, byHand: 'byHand' in outcome };
        } else if (outcome.problem === 'silence') {
          failures = 0;
          // Some devices end a silence at once; this keeps the microphone from being restarted without a break
          if (Date.now() - since < 1000) await pause(300);
        } else if (outcome.problem === 'failed' && (failures += 1) < MAX_FAILURES) {
          await pause(600);
        } else {
          failures = 0;
          voiceWorks = false;
          setTyping(true);
          await say(outcome.problem === 'blocked' ? PHRASES.blocked : PHRASES.failed);
        }
      }
    };

    // The next sentence that is meant for the System. "Wait" holds everything until the customer says "continue", taps the
    // symbol, or gives an answer by hand
    const hear = async (): Promise<string> => {
      for (;;) {
        const { text } = await nextSentence(false);
        const { products, categories } = latest.current;
        if (!asksToWait(text, products, categories)) return text;
        const question = lastSaid;
        await say(PHRASES.waiting);
        let next: string | null = null;
        let reopened = false;
        while (next === null) {
          const said = await nextSentence(true);
          reopened = said.reopened ?? false;
          next = continuesWith(said.text, products, categories) ?? (said.byHand ? said.text : null);
        }
        if (next) return next;
        // Opened by a tap: it listens at once instead of repeating itself aloud
        if (!reopened) await say(question);
        else if (lastSaid === PHRASES.waiting) setReply(lastSaid = question);
      }
    };

    const end = async (): Promise<never> => {
      await say(PHRASES.bye);
      throw new ConversationOver();
    };

    // The products meant, asking only when the words fit several. Empty when there is none, or the customer says no
    const pick = async ({ spoken, matches }: Wanted): Promise<Product[]> => {
      if (matches.length === 0) {
        await say(PHRASES.notFound(spoken));
        return [];
      }
      if (matches.length === 1) return matches;
      setOptions(matches);
      try {
        await say(PHRASES.which(spoken));
        for (;;) {
          show(PHRASES.which(spoken));
          const answer = await hear();
          const chosen = choose(answer, matches, latest.current.categories);
          if (chosen.length > 0) return chosen;
          const { type } = understand(answer, [], []);
          if (type === 'stop') await end();
          if (type === 'no') return [];
          // Leaves this product out; the conversation takes "checkout" as its next sentence
          if (type === 'checkout') {
            queuedRef.current = 'checkout';
            return [];
          }
          if (type === 'back') {
            return [];
          }
        }
      } finally {
        setOptions([]);
      }
    };

    // Shrinks to the symbol and goes through checkout, telling the customer what is ordered, where it goes and what to pay.
    // True when that is done; false when the customer opened the window again on the way, to go on talking
    const checkout = async (): Promise<boolean> => {
      if (latest.current.cart.length === 0) {
        await say(PHRASES.cartEmpty);
        return false;
      }
      latest.current.onSmallChange(true);
      setStatus('working');
      // Time to shrink, which cuts short whatever is being said
      await pause(200);
      const outcome = await until(latest.current.actions.startCheckout((step) => {
        if (step.at === 'review') return tell(PHRASES.ordering(spokenList(latest.current.cart), cartSummary()[1]));
        setStep(step.at === 'address' ? 2 : 3);
        if (step.at === 'address') return tell(PHRASES.deliverTo(step.name, step.address, step.pinCode));
        chime('done');
        return tell(PHRASES.payment(rupees(step.toPay)));
      }));
      if (outcome?.at === 'address') await tell(PHRASES.addressMissing);
      // Opening the window ends checkout first and then shows it
      await pause(100);
      if (latest.current.small) return true;
      cancelSound();
      if (latest.current.cart.length > 0) {
        setStep(1);
        show(PHRASES.soFar(...cartSummary()));
        offer = 'more';
      } else show(PHRASES.whichFirst);
      return false;
    };

    // How many of a material; null when the customer doesn't want it after all
    const askQuantity = async (product: Product): Promise<number | null> => {
      latest.current.actions.showProduct(product);
      const question = PHRASES.howManyOf(product.name, rupees(sellingPrice(product)));
      await say(question);
      for (;;) {
        show(question);
        const answer = await hear();
        const { type } = understand(answer, [], []);
        if (type === 'stop') await end();
        if (type === 'no' || type === 'back' || type === 'remove') return null;
        // Leaves this one out; the conversation takes "checkout" as its next sentence
        if (type === 'checkout') {
          queuedRef.current = 'checkout';
          return null;
        }
        // Speech recognition often writes a lone "two" or "four" like this
        const quantity = quantityIn(answer.replace(/^\W*(?:to|too)\W*$/i, 'two').replace(/^\W*for\W*$/i, 'four'));
        if (quantity !== null) return quantity;
      }
    };

    // Puts everything on the list into the cart, asking how many where that wasn't said; false when nothing was added
    const addAll = async (items: Wanted[]): Promise<boolean> => {
      setStep(0);
      const chosen: { product: Product; quantity: number }[] = [];
      // Products that are clear go in right away, so the list fills up while the others are asked about
      const unclear = (item: Wanted) => Number(item.matches.length !== 1) * 2 + Number(!item.counted);
      const ordered = [...items].sort((a, b) => unclear(a) - unclear(b));
      for (const item of ordered) {
        for (const product of await pick(item)) {
          lastProduct = product;
          const quantity = item.counted ? item.quantity : await askQuantity(product);
          if (quantity === null) continue;
          chosen.push({ product, quantity });
          latest.current.actions.addProduct(product, quantity);
        }
      }
      if (chosen.length === 0 && items.some((item) => item.matches.length > 0) && queuedRef.current === null) await say(PHRASES.nextProduct);
      if (chosen.length === 1) latest.current.actions.showProduct(chosen[0].product);
      // Gives the cart a moment to take in the last item before it is summed up
      await pause(100);
      return chosen.length > 0;
    };

    // Does what was asked; true when the conversation is finished
    const carryOut = async (text: string): Promise<boolean> => {
      const { products, categories, productOnScreen, cart, actions } = latest.current;
      const command = understand(text, products, categories);
      const previousOffer = offer;
      offer = null;
      // People talking nearby: long, and about nothing the shop has
      const named = 'items' in command && command.items.some((item) => item.matches.length > 0);
      if (!named && command.type !== 'checkout' && text.trim().split(/\s+/).length > MAX_COMMAND_WORDS) {
        show(PHRASES.again);
        offer = previousOffer;
        return false;
      }
      // What "it" means: the product on screen, or the last one talked about
      const it = productOnScreen ?? lastProduct;
      const quantity = quantityIn(text);

      // "remove cement" and "make cement five" are about what is in the cart, so only that is offered to choose from
      const pickInCart = async (): Promise<Product | null> => {
        const wanted = command.type === 'remove' || command.type === 'set' ? command.items[0] ?? (it && { spoken: it.name, quantity: 1, counted: false, matches: [it] }) : null;
        if (!wanted) {
          await say(PHRASES.whichFirst);
          return null;
        }
        const inCart = wanted.matches.filter((product) => cart.some((item) => item.id === product.id));
        if (wanted.matches.length > 0 && inCart.length === 0) {
          await say(PHRASES.notInCart(wanted.matches.length === 1 ? wanted.matches[0].name : wanted.spoken));
          return null;
        }
        return (await pick({ ...wanted, matches: inCart }))[0] ?? null;
      };

      switch (command.type) {
        case 'buy':
        case 'add': {
          // "Buy" or "order it" once the cart is filled means going on to checkout, not adding the product again
          if (command.items.length === 0 && command.type === 'buy' && (previousOffer === 'more' || previousOffer === 'checkout') && quantity === null) return checkout();
          const items = command.items.length > 0 ? command.items : it ? [{ spoken: it.name, quantity: quantity ?? 1, counted: quantity !== null, matches: [it] }] : [];
          if (items.length === 0) {
            await say(PHRASES.whichFirst);
            return false;
          }
          if (!(await addAll(items))) return false;
          setStep(1);
          // Stays for more products unless the customer said to check out in the same sentence
          if (command.type === 'add' || command.items.length === 0) {
            await say(PHRASES.added(...cartSummary(), saved()));
            offer = 'more';
            return false;
          }
          latest.current.actions.openCart();
          await say(PHRASES.accepted(...cartSummary()));
          return checkout();
        }
        case 'yes':
          if (previousOffer === 'checkout') return checkout();
          if (previousOffer === 'product') return carryOut('buy');
          // "Next material, or check out?" "Yes."
          if (previousOffer === 'more') {
            await say(PHRASES.nextProduct);
            offer = 'more';
          } else show(PHRASES.again);
          return false;
        case 'show': {
          const product = command.items[0] ? (await pick(command.items[0]))[0] : it;
          if (!product) return false;
          lastProduct = product;
          setStep(0);
          actions.showProduct(product);
          await say(PHRASES.showing(product.name, rupees(sellingPrice(product)), product.discount ?? 0));
          offer = 'product';
          return false;
        }
        case 'remove': {
          const product = await pickInCart();
          if (product) {
            actions.setQuantity(product, 0);
            await say(PHRASES.removed(product.name));
            offer = previousOffer;
          }
          return false;
        }
        case 'set': {
          const product = await pickInCart();
          if (!product) return false;
          let wanted = quantity;
          if (wanted === null) {
            await say(PHRASES.howMany);
            const answer = await hear();
            wanted = quantityIn(answer);
            // "Check out" or "go back" instead of a number
            if (wanted === null && understand(answer, [], []).type !== 'unknown') {
              offer = previousOffer;
              return carryOut(answer);
            }
          }
          if (wanted === null) {
            show(PHRASES.again);
            return false;
          }
          actions.setQuantity(product, wanted);
          await say(PHRASES.updated(product.name, wanted));
          offer = previousOffer;
          return false;
        }
        case 'cart':
          if (cart.length === 0) {
            await say(PHRASES.cartEmpty);
            return false;
          }
          setStep(1);
          actions.openCart();
          await say(PHRASES.cart(...cartSummary()));
          offer = 'checkout';
          return false;
        case 'checkout':
          return checkout();
        case 'orders':
        case 'home':
          actions.goTo(command.type);
          await say(PHRASES.opened);
          return false;
        case 'back':
          await say(actions.goBack() ? PHRASES.back : PHRASES.noBack);
          // The product that was on offer is no longer on the screen
          if (previousOffer !== 'product') offer = previousOffer;
          return false;
        case 'coupon':
          if (latest.current.coupon.eligible === false) await say(PHRASES.noCoupon);
          else {
            latest.current.coupon.setApplied(true);
            await say(PHRASES.coupon(FIRST_ORDER_COUPON.code));
          }
          offer = previousOffer;
          return false;
        case 'help':
          await say(PHRASES.help);
          offer = previousOffer;
          return false;
        case 'stop':
          return end();
        case 'no':
          // "Next material, or check out?" "No."
          if (previousOffer === 'more') return checkout();
          await say(PHRASES.whichFirst);
          return false;
        default:
          // Just a number after a product was shown: how many to buy
          if (previousOffer === 'product' && quantity !== null) return carryOut(`buy ${quantity}`);
          show(PHRASES.again);
          offer = previousOffer;
          return false;
      }
    };

    const converse = async () => {
      prepareToListen();
      chime('open');
      await pause(450);
      await say(PHRASES.greeting);
      for (;;) {
        const text = await hear();
        busy = true;
        if (await carryOut(text)) return;
        busy = false;
      }
    };
    converse()
      .catch((error) => { if (!(error instanceof ConversationOver)) console.error('Voice assistant failed:', error); })
      .finally(() => { if (alive) latest.current.onClose(); });

    // Never keeps the microphone open behind another app
    const appState = AppState.addEventListener('change', (state) => { if (state === 'background') latest.current.onClose(); });

    return () => {
      alive = false;
      appState.remove();
      cancelSound();
    };
  }, [level]);

  // Gives an answer by hand; while the System speaks, it is cut short and takes the answer next
  const answer = (text: string) => {
    if (answerRef.current) {
      answerRef.current(text);
      return;
    }
    queuedRef.current = text;
    wakeRef.current?.();
  };

  const submit = () => {
    const text = typed.trim();
    if (!text) return;
    setTyped('');
    answer(text);
  };

  if (props.small) return null;

  const { cart, productOnScreen, actions } = props;
  const changeByHand = (product: Product, change: number) => {
    const quantity = cart.find((item) => item.id === product.id)?.quantity ?? 0;
    if (quantity === 0) actions.addProduct(product, change);
    else actions.setQuantity(product, quantity + change);
    setStep((current) => Math.max(current, 1));
  };
  const productRow = (product: Product) => (
    <ProductRow key={product.id} product={product} quantity={cart.find((item) => item.id === product.id)?.quantity ?? 0} onChange={(change) => changeByHand(product, change)} />
  );
  // Typing a name in the command field also finds products; a whole command such as "2 cement, 1 drip kit" finds none
  const found = typed.trim().length > 1 ? searchProducts(typed, props.products, props.categories) : [];
  const choosing = options.length > 0;
  const showFound = !choosing && found.length > 0;
  const showCart = !choosing && !showFound && step < 2;
  // The window covers the product page's own picture and price, so a product being shown has them here until it is
  // in the cart
  const shownProduct = step === 0 && productOnScreen && !cart.some((item) => item.id === productOnScreen.id) ? productOnScreen : null;
  // Longer lists scroll, so the app stays visible below the window
  const listHeight = Math.max(120, Math.round(screenHeight * 0.32));

  return (
    <KeyboardAvoidingView behavior="padding" pointerEvents="box-none" style={[styles.layer, { paddingTop: insets.top }]}>
      {props.blurPage && <PageBlur page={props.page} />}
      {/* Gives way first when the window needs the room, as with the keyboard open on a small phone */}
      <Animated.View pointerEvents="none" style={[styles.topBarSpace, { height: top }]} />
      <SystemFrame>
        <View style={styles.titleRow}>
          <Pressable onPress={props.onBack} hitSlop={10} accessibilityRole="button" accessibilityLabel="Shrink Assistant" style={[styles.close, styles.back]}>
            <Ionicons name="chevron-back" size={20} color={ICE} />
          </Pressable>
          <View style={styles.alertIcon}><Text style={styles.alertMark}>!</Text></View>
          <View style={styles.titleBox}><Text style={styles.title}>ASSISTANT</Text></View>
          <Pressable onPress={props.onClose} hitSlop={10} accessibilityRole="button" accessibilityLabel="Close Assistant" style={[styles.close, { right: -4 }]}>
            <Ionicons name="close" size={20} color={ICE} />
          </Pressable>
        </View>

        <View style={styles.talkRow}>
          <Pressable onPress={() => wakeRef.current?.()} accessibilityRole="button" accessibilityLabel="Talk">
            <Orb status={status} />
          </Pressable>
          <View style={styles.words}>
            <Text style={styles.reply}>{reply}</Text>
            {heard ? <Text numberOfLines={3} style={styles.heard}>“{heard}”</Text> : null}
            <View style={styles.statusRow}>
              <Text style={styles.status}>{STATUS_TEXT[status]}</Text>
              {(status === 'listening' || status === 'waiting') && <VoiceLevel level={level} />}
            </View>
          </View>
        </View>

        {choosing && (
          <ScrollList maxHeight={listHeight}>
            {options.map((product, index) => (
              <Pressable
                key={product.id}
                onPress={() => answer(String(index + 1))}
                accessibilityRole="button"
                style={({ pressed }) => [styles.option, pressed && { opacity: 0.6 }]}
              >
                <Text style={styles.optionNumber}>{index + 1}</Text>
                <ProductDetails product={product} quantity={0} />
              </Pressable>
            ))}
          </ScrollList>
        )}

        {typing && (
          <View style={styles.typeRow}>
            <TextInput
              value={typed}
              onChangeText={setTyped}
              onSubmitEditing={submit}
              submitBehavior="submit"
              returnKeyType="send"
              placeholder="2 cement, 1 drip kit, 3 led bulb"
              placeholderTextColor="rgba(234, 247, 255, 0.6)"
              accessibilityLabel="Type a command"
              style={styles.input}
            />
            <Pressable onPress={submit} accessibilityRole="button" accessibilityLabel="Send" style={({ pressed }) => [styles.send, pressed && { opacity: 0.6 }]}>
              <Ionicons name="arrow-up" size={20} color={DEEP} />
            </Pressable>
          </View>
        )}

        {showFound && <ScrollList maxHeight={listHeight}>{found.map(productRow)}</ScrollList>}

        {showCart && (shownProduct || cart.length > 0) && (
          <ScrollList maxHeight={listHeight}>
            {shownProduct && productRow(shownProduct)}
            {/* Newest first, so what was just said is always in view */}
            {[...cart].reverse().map(productRow)}
          </ScrollList>
        )}

        {!choosing && step < 2 && (
          <>
            {cart.length > 0 && (
              <View style={styles.questTotal}>
                <Text style={styles.questTotalText}>{countOf(cart)} {countOf(cart) === 1 ? 'ITEM' : 'ITEMS'}</Text>
                {savedOn(cart) > 0 && <Text style={styles.saved}>You save {rupees(savedOn(cart))}</Text>}
                <Text style={styles.questTotalText}>{rupees(totalOf(cart))}</Text>
              </View>
            )}
            <View style={styles.questFooter}>
              <Pressable
                onPress={() => { actions.goTo('categories'); props.onSmallChange(true); }}
                accessibilityRole="button"
                style={({ pressed }) => [styles.checkout, styles.byHand, pressed && { opacity: 0.6 }]}
              >
                <Ionicons name="add" size={18} color={ICE} />
                <Text style={[styles.checkoutText, { color: ICE }]}>ADD BY HAND</Text>
              </Pressable>
              {cart.length > 0 && (
                <Pressable onPress={() => { setTyped(''); answer('checkout'); }} accessibilityRole="button" style={({ pressed }) => [styles.checkout, pressed && { opacity: 0.6 }]}>
                  <Text style={styles.checkoutText}>CHECKOUT</Text>
                </Pressable>
              )}
            </View>
          </>
        )}

        <View style={styles.steps}>
          {STEPS.map((name, index) => (
            <View key={name} style={styles.step}>
              <View style={[styles.stepBar, index <= step && styles.stepBarDone]} />
              <Text numberOfLines={1} style={[styles.stepName, index <= step && styles.stepNameDone]}>{name}</Text>
            </View>
          ))}
        </View>
      </SystemFrame>
    </KeyboardAvoidingView>
  );
}

// A list that scrolls once it is taller than `maxHeight`, and says so, since a phone hides its scroll bar
function ScrollList({ maxHeight, children }: { maxHeight: number; children: ReactNode }) {
  const [visible, setVisible] = useState(0);
  const [full, setFull] = useState(0);
  return (
    <View style={styles.list}>
      <ScrollView
        style={{ flexGrow: 0, flexShrink: 1, maxHeight }}
        keyboardShouldPersistTaps="handled"
        persistentScrollbar
        indicatorStyle="white"
        onLayout={(event) => setVisible(event.nativeEvent.layout.height)}
        onContentSizeChange={(_, height) => setFull(height)}
      >
        {children}
      </ScrollView>
      {visible > 0 && full > visible + 4 && (
        <View style={styles.scrollHint}>
          <Ionicons name="swap-vertical" size={13} color={CYAN} />
          <Text style={styles.status}>Scroll to see all</Text>
        </View>
      )}
    </View>
  );
}

// Picture, name, price and discount: what a customer should know before buying
function ProductDetails({ product, quantity }: { product: Product; quantity: number }) {
  const price = sellingPrice(product);
  const discount = product.discount ?? 0;
  return (
    <>
      {product.imageUrl ? (
        <Image source={{ uri: product.imageUrl }} style={styles.picture} resizeMode="contain" />
      ) : (
        <View style={[styles.picture, { backgroundColor: product.color }]}><Text style={styles.emoji}>{product.emoji}</Text></View>
      )}
      <View style={styles.details}>
        <Text numberOfLines={2} style={styles.rowName}>{product.name}</Text>
        <Text numberOfLines={1} style={styles.optionUnit}>{product.unit}</Text>
        <View style={styles.prices}>
          <Text style={styles.rowPrice}>{rupees(price)}</Text>
          {discount > 0 && <Text style={styles.oldPrice}>{rupees(product.price)}</Text>}
          {discount > 0 && <Text style={styles.discount}>{discount}% OFF</Text>}
        </View>
        {quantity > 1 && <Text style={styles.optionUnit}>{quantity} for {rupees(quantity * price)}</Text>}
      </View>
    </>
  );
}

// A product with buttons to add it or change how many by hand
function ProductRow({ product, quantity, onChange }: { product: Product; quantity: number; onChange: (change: number) => void }) {
  const button = (change: number, icon: 'add' | 'remove', label: string) => (
    <Pressable onPress={() => onChange(change)} hitSlop={4} accessibilityRole="button" accessibilityLabel={`${label} ${product.name}`} style={({ pressed }) => [styles.stepButton, pressed && { opacity: 0.6 }]}>
      <Ionicons name={icon} size={18} color={ICE} />
    </Pressable>
  );
  return (
    <View style={styles.questRow}>
      <ProductDetails product={product} quantity={quantity} />
      {quantity > 0 && button(-1, 'remove', 'One less')}
      {quantity > 0 && <Text style={styles.questCount}>{quantity}</Text>}
      {button(1, 'add', quantity > 0 ? 'One more' : 'Add')}
    </View>
  );
}

// The see-through pane with its double glowing border. It opens from a line of light, and a faint scan passes over it
function SystemFrame({ children }: { children: ReactNode }) {
  const open = useRef(new Animated.Value(0)).current;
  const scan = useRef(new Animated.Value(0)).current;
  const [height, setHeight] = useState(0);

  useEffect(() => {
    Animated.timing(open, { toValue: 1, duration: 420, easing: Easing.out(Easing.cubic), useNativeDriver }).start();
    const loop = Animated.loop(Animated.timing(scan, { toValue: 1, duration: 3600, easing: Easing.linear, useNativeDriver }));
    loop.start();
    return () => loop.stop();
  }, [open, scan]);

  return (
    <Animated.View
      onLayout={(event) => setHeight(event.nativeEvent.layout.height)}
      style={[styles.window, {
        opacity: open.interpolate({ inputRange: [0, 0.15, 1], outputRange: [0, 1, 1] }),
        transform: [
          { scaleX: open.interpolate({ inputRange: [0, 0.45, 1], outputRange: [0.1, 1, 1] }) },
          { scaleY: open.interpolate({ inputRange: [0, 0.45, 1], outputRange: [0.01, 0.02, 1] }) },
        ],
      }]}
    >
      <View pointerEvents="none" style={styles.scanArea}>
        <Animated.View style={[styles.scan, { transform: [{ translateY: scan.interpolate({ inputRange: [0, 1], outputRange: [-70, height || 1] }) }] }]} />
      </View>
      <View pointerEvents="none" style={styles.innerBorder} />
      <View pointerEvents="none" style={[styles.edge, { top: -2 }]} />
      <View pointerEvents="none" style={[styles.edge, { bottom: -2 }]} />
      {children}
    </Animated.View>
  );
}

// Bars that rise with the customer's voice, so they can see they are being heard
const BARS = [0.35, 0.6, 0.45, 0.85, 0.65, 1, 0.75, 0.95, 0.55, 0.8, 0.4, 0.6, 0.3];
function VoiceLevel({ level }: { level: Animated.Value }) {
  return (
    <View style={styles.bars} accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
      {BARS.map((reach, index) => (
        <Animated.View key={index} style={[styles.bar, { transform: [{ scaleY: level.interpolate({ inputRange: [0, 1], outputRange: [0.14, reach] }) }] }]} />
      ))}
    </View>
  );
}

// The glowing symbol: rings spread from it while listening, and it beats while speaking
function Orb({ status }: { status: Status }) {
  const pulse = useRef(new Animated.Value(0)).current;

  useEffect(() => {
    pulse.setValue(0);
    if (status === 'paused' || status === 'waiting') return;
    const loop = Animated.loop(Animated.timing(pulse, { toValue: 1, duration: status === 'listening' ? 1300 : 650, easing: Easing.inOut(Easing.quad), useNativeDriver }));
    loop.start();
    return () => loop.stop();
  }, [pulse, status]);

  return (
    <View style={styles.orbArea}>
      {status === 'listening' && (
        <Animated.View
          style={[styles.orbRing, {
            opacity: pulse.interpolate({ inputRange: [0, 0.15, 1], outputRange: [0, 0.9, 0] }),
            transform: [{ scale: pulse.interpolate({ inputRange: [0, 1], outputRange: [0.95, 1.35] }) }],
          }]}
        />
      )}
      <Animated.View
        style={[styles.orb, (status === 'paused' || status === 'waiting') && styles.orbPaused, {
          transform: [{ scale: status === 'speaking' ? pulse.interpolate({ inputRange: [0, 0.5, 1], outputRange: [1, 1.07, 1] }) : 1 }],
        }]}
      >
        <AssistantSymbol size={72} />
      </Animated.View>
    </View>
  );
}

// Browsers can also blur what is behind the glass, so it can be clearer there
const GLASS = Platform.OS === 'web'
  ? ({ backgroundColor: 'rgba(3, 26, 74, 0.76)', backdropFilter: 'blur(5px)' } as unknown as ViewStyle)
  : { backgroundColor: 'rgba(3, 26, 74, 0.84)' };
const GLOW = { textShadowColor: 'rgba(95, 208, 255, 0.85)', textShadowOffset: { width: 0, height: 0 }, textShadowRadius: 8 };

const styles = StyleSheet.create({
  layer: { bottom: 0, justifyContent: 'flex-start', left: 0, position: 'absolute', right: 0, top: 0, zIndex: 50 },
  window: { ...GLASS, borderColor: CYAN, borderWidth: 1, boxShadow: '0px 0px 22px rgba(64, 180, 255, 0.55), inset 0px 0px 30px rgba(64, 170, 255, 0.25)', flexShrink: 1, marginHorizontal: 9, marginVertical: 14, padding: 18 },
  topBarSpace: { flexShrink: 1000 },
  innerBorder: { borderColor: CYAN_SOFT, borderWidth: 1, bottom: 4, left: 4, position: 'absolute', right: 4, top: 4 },
  // The bright bars along the top and bottom, a little wider than the window
  edge: { backgroundImage: `linear-gradient(to right, transparent, ${CYAN} 15%, #FFFFFF 50%, ${CYAN} 85%, transparent)`, boxShadow: `0px 0px 10px ${CYAN}`, height: 3, left: -8, position: 'absolute', right: -8 },
  scanArea: { ...StyleSheet.absoluteFill, overflow: 'hidden' },
  scan: { backgroundImage: 'linear-gradient(to bottom, rgba(95, 208, 255, 0), rgba(95, 208, 255, 0.16))', height: 70, left: 0, position: 'absolute', right: 0, top: 0 },
  titleRow: { alignItems: 'center', flexDirection: 'row', gap: 10, justifyContent: 'center' },
  alertIcon: { alignItems: 'center', borderColor: ICE, borderRadius: 12, borderWidth: 1.5, height: 24, justifyContent: 'center', width: 24 },
  alertMark: { ...GLOW, color: ICE, fontFamily: FONT_FAMILY, fontSize: 14, fontWeight: '800', lineHeight: 18 },
  titleBox: { borderColor: CYAN_SOFT, borderWidth: 1, paddingHorizontal: 14, paddingVertical: 4 },
  title: { ...GLOW, color: ICE, fontFamily: FONT_FAMILY, fontSize: 16, fontWeight: '700', letterSpacing: 2.5 },
  close: { alignItems: 'center', height: 28, justifyContent: 'center', position: 'absolute', width: 28 },
  back: { left: -4 },
  talkRow: { alignItems: 'center', flexDirection: 'row', gap: 12, marginTop: 8 },
  words: { flex: 1, gap: 4, justifyContent: 'center', minHeight: 86 },
  reply: { ...GLOW, color: ICE, fontFamily: FONT_FAMILY, fontSize: 17, fontWeight: '600', lineHeight: 24 },
  heard: { color: '#A9E4FF', fontFamily: FONT_FAMILY, fontSize: 14.5, lineHeight: 20 },
  statusRow: { alignItems: 'center', flexDirection: 'row', gap: 10, height: 20 },
  status: { color: CYAN, fontFamily: FONT_FAMILY, flexShrink: 0, fontSize: 13 },
  // Cut short on narrow phones, so the words beside them stay on one line
  bars: { alignItems: 'center', flexDirection: 'row', flexShrink: 1, gap: 3, height: 20, overflow: 'hidden' },
  bar: { backgroundColor: CYAN, borderRadius: 1.5, height: 20, width: 3 },
  orbArea: { alignItems: 'center', height: 86, justifyContent: 'center', width: 86 },
  orb: { borderRadius: 36, boxShadow: '0px 0px 16px rgba(95, 208, 255, 0.6)', height: 72, width: 72 },
  orbPaused: { boxShadow: 'none', opacity: 0.5 },
  orbRing: { borderColor: CYAN, borderRadius: 36, borderWidth: 1.5, height: 72, position: 'absolute', width: 72 },
  option: { alignItems: 'center', backgroundColor: 'rgba(64, 160, 255, 0.16)', borderColor: CYAN_SOFT, borderWidth: 1, flexDirection: 'row', gap: 10, marginTop: 6, minHeight: 44, paddingHorizontal: 10, paddingVertical: 4 },
  optionNumber: { ...GLOW, color: ICE, fontFamily: FONT_FAMILY, fontSize: 17, fontWeight: '800', width: 16 },
  optionUnit: { color: '#B9D9EE', fontFamily: FONT_FAMILY, fontSize: 12 },
  rowName: { color: ICE, fontFamily: FONT_FAMILY, fontSize: 14, fontWeight: '600' },
  rowPrice: { color: ICE, fontFamily: FONT_FAMILY, fontSize: 14, fontWeight: '700' },
  list: { borderColor: CYAN_SOFT, borderTopWidth: 1, flexShrink: 1, marginTop: 8 },
  scrollHint: { alignItems: 'center', flexDirection: 'row', gap: 4, justifyContent: 'center', paddingTop: 4 },
  picture: { alignItems: 'center', backgroundColor: '#FFFFFF', borderRadius: 4, height: 52, justifyContent: 'center', width: 52 },
  emoji: { fontSize: 26 },
  details: { flex: 1, minWidth: 0 },
  prices: { alignItems: 'center', columnGap: 6, flexDirection: 'row', flexWrap: 'wrap' },
  oldPrice: { color: '#B9D9EE', fontFamily: FONT_FAMILY, fontSize: 12, textDecorationLine: 'line-through' },
  discount: { backgroundColor: '#FFD60A', borderRadius: 3, color: DEEP, fontFamily: FONT_FAMILY, fontSize: 11, fontWeight: '800', overflow: 'hidden', paddingHorizontal: 5, paddingVertical: 1 },
  saved: { color: '#FFD60A', fontFamily: FONT_FAMILY, fontSize: 13, fontWeight: '700' },
  questRow: { alignItems: 'center', borderBottomWidth: 1, borderColor: 'rgba(95, 208, 255, 0.18)', flexDirection: 'row', gap: 8, paddingRight: 6, paddingVertical: 6 },
  questCount: { color: ICE, fontFamily: FONT_FAMILY, fontSize: 15, fontWeight: '800', minWidth: 20, textAlign: 'center' },
  stepButton: { alignItems: 'center', backgroundColor: 'rgba(64, 160, 255, 0.25)', borderColor: CYAN_SOFT, borderWidth: 1, height: 36, justifyContent: 'center', width: 34 },
  questTotal: { borderColor: CYAN_SOFT, borderTopWidth: 1, flexDirection: 'row', justifyContent: 'space-between', marginTop: 4, paddingTop: 6 },
  questTotalText: { ...GLOW, color: ICE, fontFamily: FONT_FAMILY, fontSize: 14, fontWeight: '800', letterSpacing: 0.5 },
  questFooter: { alignItems: 'center', flexDirection: 'row', gap: 10, marginTop: 8 },
  checkout: { alignItems: 'center', backgroundColor: CYAN, flex: 1, flexDirection: 'row', gap: 4, height: 44, justifyContent: 'center' },
  byHand: { backgroundColor: 'rgba(64, 160, 255, 0.16)', borderColor: CYAN, borderWidth: 1 },
  checkoutText: { color: DEEP, fontFamily: FONT_FAMILY, fontSize: 13, fontWeight: '800', letterSpacing: 1 },
  typeRow: { alignItems: 'center', flexDirection: 'row', gap: 8, marginTop: 10 },
  input: { backgroundColor: 'rgba(64, 160, 255, 0.14)', borderColor: CYAN_SOFT, borderWidth: 1, color: ICE, flex: 1, fontFamily: FONT_FAMILY, fontSize: 15, height: 44, minWidth: 0, paddingHorizontal: 12 },
  send: { alignItems: 'center', backgroundColor: CYAN, height: 44, justifyContent: 'center', width: 44 },
  steps: { flexDirection: 'row', gap: 6, marginTop: 12 },
  step: { flex: 1, gap: 4 },
  stepBar: { backgroundColor: 'rgba(234, 247, 255, 0.25)', height: 3 },
  stepBarDone: { backgroundColor: CYAN, boxShadow: `0px 0px 8px ${CYAN}` },
  stepName: { color: '#B9D9EE', fontFamily: FONT_FAMILY, fontSize: 11, textAlign: 'center' },
  stepNameDone: { color: ICE, fontWeight: '700' },
});
