import { useEffect, useRef, useState } from 'react';
import type { ReactNode } from 'react';
import { Animated, AppState, Easing, KeyboardAvoidingView, Platform, Pressable, ScrollView, StyleSheet, Text, TextInput, View, ViewStyle } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { JagannathEmblem } from './JagannathEmblem';
import { FONT_FAMILY } from './Typography';
import { FIRST_ORDER_COUPON } from '../config/coupons';
import { useCoupon } from '../context/CouponContext';
import type { CartItem, Category, Product } from '../types/catalog';
import { sellingPrice } from '../utils/pricing';
import { choose, quantityIn, understand, Wanted } from '../voice/commands';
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

type VoiceActions = {
  showProduct: (product: Product) => void;
  addProduct: (product: Product, quantity: number) => void;
  // 0 takes the product out of the cart
  setQuantity: (product: Product, quantity: number) => void;
  openCart: () => void;
  goTo: (tab: 'home' | 'orders') => void;
  // Signs in if needed, then goes through checkout up to the payment method
  startCheckout: () => Promise<CheckoutOutcome>;
};

type VoiceSystemProps = {
  products: Product[];
  categories: Category[];
  cart: CartItem[];
  productOnScreen: Product | null;
  isAuthenticated: boolean;
  // Out of sight while the customer signs in; the conversation goes on afterwards
  hidden: boolean;
  actions: VoiceActions;
  onClose: () => void;
};

type Status = 'speaking' | 'listening' | 'working' | 'paused';
const STATUS_TEXT: Record<Status, string> = { speaking: 'Speaking', listening: 'Listening, speak now', working: 'Analyzing...', paused: 'Standby' };
const STEPS = ['Product', 'Cart', 'Address', 'Payment'];
// After this many silences in a row the microphone is switched off until the symbol is tapped
const MAX_SILENCES = 3;

// Thrown inside the conversation once the window has closed, so nothing after that point runs
class ConversationOver extends Error {}

const rupees = (amount: number) => `₹${amount.toLocaleString('en-IN')}`;
const countOf = (cart: CartItem[]) => cart.reduce((sum, item) => sum + item.quantity, 0);
const totalOf = (cart: CartItem[]) => cart.reduce((sum, item) => sum + item.quantity * sellingPrice(item), 0);

// The voice assistant: a see-through, glowing "System" window over the bottom of the app, like the ones in fantasy games.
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

  useEffect(() => {
    let alive = true;
    let cancelSound: () => void = () => {};
    let voiceWorks = canListen();
    // What "yes", "buy it" or a bare number would refer to
    let offer: 'product' | 'more' | 'checkout' | null = null;
    let lastProduct: Product | null = null;

    const until = async <T,>(promise: Promise<T>): Promise<T> => {
      const value = await promise;
      if (!alive) throw new ConversationOver();
      return value;
    };
    const pause = (ms: number) => until(new Promise<void>((resolve) => { setTimeout(resolve, ms); }));
    const cartSummary = (): [number, string] => [countOf(latest.current.cart), rupees(totalOf(latest.current.cart))];

    const say = async (text: string) => {
      setReply(text);
      setStatus('speaking');
      const speech = speak(spokenForm(text), SPEECH_LANGUAGE);
      cancelSound = speech.cancel;
      // Tapping the symbol skips to the end of what is being said
      wakeRef.current = speech.cancel;
      await until(speech.done);
      wakeRef.current = null;
      // Lets the speaker fall silent before the microphone opens, so it doesn't hear itself
      setStatus('working');
      await pause(200);
    };

    // Waits for the customer's next sentence, spoken or typed
    const hear = async (): Promise<string> => {
      let silences = 0;
      for (;;) {
        if (queuedRef.current !== null) {
          const text = queuedRef.current;
          queuedRef.current = null;
          setHeard(text);
          return text;
        }
        setHeard('');
        const typedText = new Promise<{ text: string }>((resolve) => { answerRef.current = (text) => resolve({ text }); });
        const woken = new Promise<'woken'>((resolve) => { wakeRef.current = () => resolve('woken'); });
        const paused = !voiceWorks || silences >= MAX_SILENCES;
        setStatus(paused ? 'paused' : 'listening');
        const listening = paused ? null : listen(SPEECH_LANGUAGE, {
          onPartial: (text) => { if (alive) setHeard(text); },
          onLevel: (loudness) => Animated.timing(level, { toValue: loudness, duration: 90, useNativeDriver }).start(),
          onFinished: () => {
            if (!alive) return;
            chime('heard');
            setStatus('working');
          },
        });
        if (listening) cancelSound = listening.cancel;

        // While listening, tapping the symbol does nothing: it is already listening
        const outcome = await until<'woken' | Heard>(Promise.race(listening ? [typedText, listening.result] : [typedText, woken]));
        answerRef.current = null;
        wakeRef.current = null;
        if (outcome === 'woken') {
          silences = 0;
          voiceWorks = canListen();
        } else if ('text' in outcome) {
          listening?.cancel();
          setHeard(outcome.text);
          setStatus('working');
          return outcome.text;
        } else if (outcome.problem === 'silence') {
          silences += 1;
          if (silences >= MAX_SILENCES) setReply(PHRASES.waiting);
        } else {
          voiceWorks = false;
          setTyping(true);
          await say(outcome.problem === 'blocked' ? PHRASES.blocked : PHRASES.failed);
        }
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
        for (;;) {
          await say(PHRASES.which(spoken));
          const answer = await hear();
          const chosen = choose(answer, matches, latest.current.categories);
          if (chosen.length > 0) return chosen;
          const { type } = understand(answer, [], []);
          if (type === 'stop') await end();
          if (type === 'no') return [];
        }
      } finally {
        setOptions([]);
      }
    };

    // True when checkout took over and the assistant's work is done
    const checkout = async (): Promise<boolean> => {
      if (latest.current.cart.length === 0) {
        await say(PHRASES.cartEmpty);
        return false;
      }
      setStep(2);
      if (!latest.current.isAuthenticated) await say(PHRASES.signIn);
      // Shown but not spoken: the steps take only a moment
      setReply(PHRASES.address);
      setStatus('working');
      const outcome = await until(latest.current.actions.startCheckout());
      if (outcome?.at === 'payment') {
        setStep(3);
        chime('done');
        await say(PHRASES.payment(rupees(outcome.toPay)));
      } else if (outcome?.at === 'address') {
        await say(PHRASES.addressMissing);
      }
      return true;
    };

    // Puts everything on the list into the cart at once; false when nothing was added
    const addAll = async (items: Wanted[]): Promise<boolean> => {
      setStep(0);
      const chosen: { product: Product; quantity: number }[] = [];
      // Products that are clear go in right away, so the list fills up while the others are asked about
      const ordered = [...items].sort((a, b) => Number(a.matches.length !== 1) - Number(b.matches.length !== 1));
      for (const item of ordered) {
        for (const product of await pick(item)) {
          lastProduct = product;
          chosen.push({ product, quantity: item.quantity });
          latest.current.actions.addProduct(product, item.quantity);
        }
      }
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
      // What "it" means: the product on screen, or the last one talked about
      const it = productOnScreen ?? lastProduct;
      const quantity = quantityIn(text);

      // "remove cement" and "make cement five" are about what is in the cart, so only that is offered to choose from
      const pickInCart = async (): Promise<Product | null> => {
        const wanted = command.type === 'remove' || command.type === 'set' ? command.items[0] ?? (it && { spoken: it.name, quantity: 1, matches: [it] }) : null;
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
          const items = command.items.length > 0 ? command.items : it ? [{ spoken: it.name, quantity: quantity ?? 1, matches: [it] }] : [];
          if (items.length === 0) {
            await say(PHRASES.whichFirst);
            return false;
          }
          if (!(await addAll(items))) return false;
          setStep(1);
          // Stays for more products unless the customer said to check out in the same sentence
          if (command.type === 'add' || command.items.length === 0) {
            await say(PHRASES.added(...cartSummary()));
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
          // "Anything else?" "Yes."
          await say(previousOffer === 'more' ? PHRASES.nextProduct : PHRASES.again);
          if (previousOffer === 'more') offer = 'more';
          return false;
        case 'show': {
          const product = command.items[0] ? (await pick(command.items[0]))[0] : it;
          if (!product) return false;
          lastProduct = product;
          setStep(0);
          actions.showProduct(product);
          await say(PHRASES.showing(product.name, rupees(sellingPrice(product))));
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
            wanted = quantityIn(await hear());
          }
          if (wanted === null) {
            await say(PHRASES.again);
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
          // "Anything else?" "No."
          if (previousOffer === 'more') return checkout();
          await say(PHRASES.whichFirst);
          return false;
        default:
          // Just a number after a product was shown: how many to buy
          if (previousOffer === 'product' && quantity !== null) return carryOut(`buy ${quantity}`);
          await say(PHRASES.again);
          offer = previousOffer;
          return false;
      }
    };

    const converse = async () => {
      prepareToListen();
      chime('open');
      await pause(450);
      await say(PHRASES.greeting);
      while (!(await carryOut(await hear()))) { /* until the work is done */ }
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

  if (props.hidden) return null;

  const { cart } = props;
  const heading = options.length > 0 ? 'SELECT' : step === 3 ? 'QUEST COMPLETE' : step >= 0 ? 'QUEST INFO' : 'NOTIFICATION';

  return (
    <KeyboardAvoidingView behavior="padding" pointerEvents="box-none" style={styles.layer}>
      <SystemFrame>
        <View style={styles.titleRow}>
          <View style={styles.alertIcon}><Text style={styles.alertMark}>!</Text></View>
          <View style={styles.titleBox}><Text style={styles.title}>{heading}</Text></View>
          <Pressable onPress={props.onClose} hitSlop={10} accessibilityRole="button" accessibilityLabel="Close voice shopping" style={styles.close}>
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
              {status === 'listening' && <VoiceLevel level={level} />}
            </View>
          </View>
        </View>

        {options.length > 0 ? options.map((product, index) => (
          <Pressable
            key={product.id}
            onPress={() => answer(String(index + 1))}
            accessibilityRole="button"
            style={({ pressed }) => [styles.option, pressed && { opacity: 0.6 }]}
          >
            <Text style={styles.optionNumber}>{index + 1}</Text>
            <View style={{ flex: 1 }}>
              <Text numberOfLines={1} style={styles.rowName}>{product.name}</Text>
              <Text numberOfLines={1} style={styles.optionUnit}>{product.unit}</Text>
            </View>
            <Text style={styles.rowPrice}>{rupees(sellingPrice(product))}</Text>
          </Pressable>
        )) : cart.length > 0 && step < 2 && (
          <View style={styles.quest}>
            {/* Newest first, so what was just said is always in view */}
            <ScrollView style={styles.questList} showsVerticalScrollIndicator={false}>
              {[...cart].reverse().map((item) => (
                <View key={item.id} style={styles.questRow}>
                  <Ionicons name="checkbox-outline" size={15} color={CYAN} />
                  <Text numberOfLines={1} style={[styles.rowName, { flex: 1 }]}>{item.name}</Text>
                  <Text style={styles.questCount}>[{item.quantity}]</Text>
                  <Text style={[styles.rowPrice, styles.questPrice]}>{rupees(item.quantity * sellingPrice(item))}</Text>
                </View>
              ))}
            </ScrollView>
            <View style={styles.questTotal}>
              <Text style={styles.questTotalText}>{countOf(cart)} {countOf(cart) === 1 ? 'ITEM' : 'ITEMS'}</Text>
              <Text style={styles.questTotalText}>{rupees(totalOf(cart))}</Text>
            </View>
            <View style={styles.questFooter}>
              <Text style={styles.questHint}>Name another product, or say “that’s all”</Text>
              <Pressable onPress={() => answer('checkout')} accessibilityRole="button" style={({ pressed }) => [styles.checkout, pressed && { opacity: 0.6 }]}>
                <Text style={styles.checkoutText}>CHECKOUT</Text>
              </Pressable>
            </View>
          </View>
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

// The symbol inside a glowing circle: rings spread from it while listening, and it beats while speaking
function Orb({ status }: { status: Status }) {
  const pulse = useRef(new Animated.Value(0)).current;

  useEffect(() => {
    pulse.setValue(0);
    if (status === 'paused') return;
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
        style={[styles.orb, status === 'paused' && styles.orbPaused, {
          transform: [{ scale: status === 'speaking' ? pulse.interpolate({ inputRange: [0, 0.5, 1], outputRange: [1, 1.07, 1] }) : 1 }],
        }]}
      >
        <JagannathEmblem size={15} eyeColor={ICE} />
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
  layer: { bottom: 0, justifyContent: 'flex-end', left: 0, position: 'absolute', right: 0, top: 0, zIndex: 50 },
  window: { ...GLASS, borderColor: CYAN, borderWidth: 1, boxShadow: '0px 0px 22px rgba(64, 180, 255, 0.55), inset 0px 0px 30px rgba(64, 170, 255, 0.25)', margin: 14, padding: 16 },
  innerBorder: { borderColor: CYAN_SOFT, borderWidth: 1, bottom: 4, left: 4, position: 'absolute', right: 4, top: 4 },
  // The bright bars along the top and bottom, a little wider than the window
  edge: { backgroundImage: `linear-gradient(to right, transparent, ${CYAN} 15%, #FFFFFF 50%, ${CYAN} 85%, transparent)`, boxShadow: `0px 0px 10px ${CYAN}`, height: 3, left: -8, position: 'absolute', right: -8 },
  scanArea: { ...StyleSheet.absoluteFill, overflow: 'hidden' },
  scan: { backgroundImage: 'linear-gradient(to bottom, rgba(95, 208, 255, 0), rgba(95, 208, 255, 0.16))', height: 70, left: 0, position: 'absolute', right: 0, top: 0 },
  titleRow: { alignItems: 'center', flexDirection: 'row', gap: 10, justifyContent: 'center' },
  alertIcon: { alignItems: 'center', borderColor: ICE, borderRadius: 12, borderWidth: 1.5, height: 24, justifyContent: 'center', width: 24 },
  alertMark: { ...GLOW, color: ICE, fontFamily: FONT_FAMILY, fontSize: 14, fontWeight: '800', lineHeight: 18 },
  titleBox: { borderColor: CYAN_SOFT, borderWidth: 1, paddingHorizontal: 14, paddingVertical: 4 },
  title: { ...GLOW, color: ICE, fontFamily: FONT_FAMILY, fontSize: 14, fontWeight: '700', letterSpacing: 2.5 },
  close: { alignItems: 'center', height: 28, justifyContent: 'center', position: 'absolute', right: -4, width: 28 },
  talkRow: { alignItems: 'center', flexDirection: 'row', gap: 12, marginTop: 8 },
  words: { flex: 1, gap: 4, justifyContent: 'center', minHeight: 70 },
  reply: { ...GLOW, color: ICE, fontFamily: FONT_FAMILY, fontSize: 15, fontWeight: '600', lineHeight: 21 },
  heard: { color: '#A9E4FF', fontFamily: FONT_FAMILY, fontSize: 13, lineHeight: 18 },
  statusRow: { alignItems: 'center', flexDirection: 'row', gap: 10, height: 20 },
  status: { color: CYAN, fontFamily: FONT_FAMILY, fontSize: 12 },
  bars: { alignItems: 'center', flexDirection: 'row', gap: 3, height: 20 },
  bar: { backgroundColor: CYAN, borderRadius: 1.5, height: 20, width: 3 },
  orbArea: { alignItems: 'center', height: 72, justifyContent: 'center', width: 72 },
  orb: { alignItems: 'center', backgroundColor: 'rgba(20, 70, 130, 0.55)', borderColor: CYAN, borderRadius: 30, borderWidth: 1.5, boxShadow: '0px 0px 16px rgba(95, 208, 255, 0.6)', height: 60, justifyContent: 'center', width: 60 },
  orbPaused: { borderColor: CYAN_SOFT, boxShadow: 'none' },
  orbRing: { borderColor: CYAN, borderRadius: 30, borderWidth: 1.5, height: 60, position: 'absolute', width: 60 },
  option: { alignItems: 'center', backgroundColor: 'rgba(64, 160, 255, 0.16)', borderColor: CYAN_SOFT, borderWidth: 1, flexDirection: 'row', gap: 10, marginTop: 6, minHeight: 44, paddingHorizontal: 10, paddingVertical: 4 },
  optionNumber: { ...GLOW, color: ICE, fontFamily: FONT_FAMILY, fontSize: 17, fontWeight: '800', width: 16 },
  optionUnit: { color: '#B9D9EE', fontFamily: FONT_FAMILY, fontSize: 12 },
  rowName: { color: ICE, fontFamily: FONT_FAMILY, fontSize: 14, fontWeight: '600' },
  rowPrice: { color: ICE, fontFamily: FONT_FAMILY, fontSize: 14, fontWeight: '700' },
  quest: { borderColor: CYAN_SOFT, borderTopWidth: 1, marginTop: 8, paddingTop: 6 },
  questList: { maxHeight: 130 },
  questRow: { alignItems: 'center', flexDirection: 'row', gap: 8, minHeight: 26 },
  questCount: { color: CYAN, fontFamily: FONT_FAMILY, fontSize: 14, fontWeight: '700' },
  questPrice: { minWidth: 62, textAlign: 'right' },
  questTotal: { borderColor: CYAN_SOFT, borderTopWidth: 1, flexDirection: 'row', justifyContent: 'space-between', marginTop: 4, paddingTop: 6 },
  questTotalText: { ...GLOW, color: ICE, fontFamily: FONT_FAMILY, fontSize: 14, fontWeight: '800', letterSpacing: 0.5 },
  questFooter: { alignItems: 'center', flexDirection: 'row', gap: 10, marginTop: 8 },
  questHint: { color: '#B9D9EE', flex: 1, fontFamily: FONT_FAMILY, fontSize: 12, lineHeight: 16 },
  checkout: { alignItems: 'center', backgroundColor: CYAN, height: 44, justifyContent: 'center', paddingHorizontal: 16 },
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
