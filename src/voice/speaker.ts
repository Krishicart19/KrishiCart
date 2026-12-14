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

// How often to check whether the voice is still speaking
const CHECK_MS = 250;
// A voice that hasn't begun after this long isn't going to
const START_MS = 3000;

// Reads a line aloud, a little lower and brisker than normal. Resolves once it is really silent again, because the
// microphone opens next and would otherwise hear the rest of the line. When the device has no voice it resolves after about
// as long as the line takes to read on screen
export function speak(text: string, language: string): { done: Promise<void>; cancel: () => void } {
  let finished = false;
  let resolveDone = () => {};
  let check: ReturnType<typeof setInterval> | undefined;
  const done = new Promise<void>((resolve) => { resolveDone = resolve; });
  const finish = () => {
    if (finished) return;
    finished = true;
    clearInterval(check);
    resolveDone();
  };

  const begun = Date.now();
  const readingMs = 1500 + text.length * 85;
  // Far longer than any voice needs; only for one that gets stuck
  const longestMs = 6000 + text.length * 250;
  let started = false;
  check = setInterval(() => {
    const elapsed = Date.now() - begun;
    if (elapsed > longestMs) {
      Speech.stop();
      finish();
    } else if (started) {
      // Some browsers forget to say that a line has ended
      Speech.isSpeakingAsync().then((speaking) => { if (!speaking) finish(); }).catch(() => {});
    } else if (elapsed > Math.max(START_MS, readingMs)) {
      Speech.stop();
      finish();
    }
  }, CHECK_MS);

  // Some browsers never list their voices, so this doesn't wait long for them
  Promise.race([findVoice(), new Promise<undefined>((resolve) => { setTimeout(resolve, 400); })]).then((voice) => {
    if (finished) return;
    // A refused or missing voice is left to the check above
    Speech.speak(text, { language, voice, pitch: 0.88, rate: 1.1, onStart: () => { started = true; }, onDone: finish, onStopped: finish });
  }).catch(() => {});
  return {
    done,
    cancel: () => {
      finish();
      Speech.stop();
    },
  };
}

const CHIMES = {
  open: require('../../assets/sounds/system-open.wav'),
  done: require('../../assets/sounds/system-done.wav'),
};
const players: Partial<Record<keyof typeof CHIMES, AudioPlayer>> = {};

const CHIME_VOLUME = 0.3;

// The System's short, soft sounds: window opening and quest complete. Never worth an error if they can't play
export function chime(name: keyof typeof CHIMES): void {
  try {
    const player = (players[name] ??= createAudioPlayer(CHIMES[name]));
    player.volume = CHIME_VOLUME;
    player.seekTo(0).catch(() => {});
    player.play();
  } catch { /* silent */ }
}
