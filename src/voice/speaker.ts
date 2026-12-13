import { createAudioPlayer } from 'expo-audio';
import type { AudioPlayer } from 'expo-audio';
import * as Speech from 'expo-speech';

// English voices that sound calm and even, like a system announcement, where a device has them by name
const SYSTEM_VOICES = [/google uk english female/i, /hazel|sonia|libby/i, /samantha|zira|heera|neerja/i, /female/i];
let systemVoice: Promise<string | undefined> | null = null;

function findVoice(): Promise<string | undefined> {
  systemVoice ??= Speech.getAvailableVoicesAsync()
    .then((voices) => {
      const english = voices.filter((voice) => voice.language.toLowerCase().startsWith('en'));
      return SYSTEM_VOICES.map((name) => english.find((voice) => name.test(voice.name))).find(Boolean)?.identifier;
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
