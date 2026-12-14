import { createAudioPlayer } from 'expo-audio';
import type { AudioPlayer } from 'expo-audio';
import * as Speech from 'expo-speech';

// Women's voices with an Indian accent, by the names browsers and iPhones give them, best first
const INDIAN_VOICES = [/neerja/i, /heera/i, /veena|sangeeta|isha/i];
// Calm English voices for a device without any Indian one
const OTHER_VOICES = [/google uk english female/i, /hazel|sonia|libby/i, /samantha|zira/i, /female/i];
let systemVoice: Promise<string | undefined> | null = null;

function findVoice(): Promise<string | undefined> {
  systemVoice ??= Speech.getAvailableVoicesAsync()
    .then((voices) => {
      const english = voices.filter((voice) => voice.language.toLowerCase().startsWith('en'));
      // Some Android phones write en_IN
      const indian = english.filter((voice) => /^en[-_]in/i.test(voice.language));
      const pick = (names: RegExp[], from: typeof voices) => names.map((name) => from.find((voice) => name.test(voice.name))).find(Boolean)?.identifier;
      // Indian voices under other names, as on Android: naming none lets the device use its own choice for Indian English
      return indian.length > 0 ? pick(INDIAN_VOICES, indian) : pick(OTHER_VOICES, english);
    })
    .catch(() => undefined);
  return systemVoice;
}

// Reads a line aloud, a little lower and brisker than normal. Resolves when it has been said, or after about as long as
// it would take when the device has no voice, so the text can still be read on screen
export function speak(text: string, language: string): { done: Promise<void>; cancel: () => void } {
  let finish = () => {};
  let cancelled = false;
  const done = new Promise<void>((resolve) => {
    const timer = setTimeout(resolve, 1500 + text.length * 85);
    finish = () => {
      clearTimeout(timer);
      resolve();
    };
  });
  // Some browsers never list their voices, so this doesn't wait long for them
  Promise.race([findVoice(), new Promise<undefined>((resolve) => { setTimeout(resolve, 400); })]).then((voice) => {
    if (cancelled) return;
    // A refused or missing voice is left to the timer above
    Speech.speak(text, { language, voice, pitch: 0.88, rate: 1.1, onDone: () => finish(), onStopped: () => finish() });
  }).catch(() => {});
  return {
    done,
    cancel: () => {
      cancelled = true;
      finish();
      Speech.stop();
    },
  };
}

const CHIMES = {
  open: require('../../assets/sounds/system-open.wav'),
  heard: require('../../assets/sounds/system-heard.wav'),
  done: require('../../assets/sounds/system-done.wav'),
};
const players: Partial<Record<keyof typeof CHIMES, AudioPlayer>> = {};

// The System's short sounds: window opening, sentence heard, quest complete. Never worth an error if they can't play
export function chime(name: keyof typeof CHIMES): void {
  try {
    const player = (players[name] ??= createAudioPlayer(CHIMES[name]));
    player.seekTo(0).catch(() => {});
    player.play();
  } catch { /* silent */ }
}
