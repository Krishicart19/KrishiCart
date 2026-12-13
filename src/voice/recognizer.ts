import { requireOptionalNativeModule } from 'expo';
import type { ExpoSpeechRecognitionModuleType } from 'expo-speech-recognition/build/ExpoSpeechRecognitionModule.types';
import { api } from '../api';
import { canRecord, listenOnServer } from './serverRecognizer';
import type { Heard, Listen } from './recognizer.types';

// The phone's own speech recognition. It is part of an installed KrishiCart app but not of Expo Go, where this is null.
// (The package's main file can't be imported here: it throws when the native part is missing)
const recognizer = requireOptionalNativeModule<ExpoSpeechRecognitionModuleType>('ExpoSpeechRecognition');
const hasRecognizer = () => recognizer !== null && recognizer.isRecognitionAvailable();

export const canListen = () => hasRecognizer() || canRecord();

// Called when the assistant opens, so the first sentence is understood without a wait
export function prepareToListen(): void {
  if (!hasRecognizer()) api.prepareVoice();
}

// Without the phone's own recognition, the sentence is recorded and KrishiCart's server turns it into words
export const listen: Listen = (language, events) => (hasRecognizer() ? listenOnPhone(language, events) : listenOnServer(language, events));

const listenOnPhone: Listen = (language, { onPartial, onLevel, onFinished }) => {
  let finish: (outcome: Heard) => void = () => {};
  let heard = '';
  let cancelled = false;
  const subscriptions: { remove: () => void }[] = [];

  const result = new Promise<Heard>((resolve) => {
    finish = (outcome) => {
      subscriptions.splice(0).forEach((subscription) => subscription.remove());
      resolve(outcome);
    };
  });

  const begin = async () => {
    if (!recognizer) return finish({ problem: 'failed' });
    const { granted } = await recognizer.requestPermissionsAsync();
    if (cancelled) return;
    if (!granted) return finish({ problem: 'blocked' });
    subscriptions.push(
      recognizer.addListener('result', (event) => {
        heard = event.results[0]?.transcript ?? heard;
        onPartial(heard);
        if (event.isFinal && heard.trim()) finish({ text: heard });
      }),
      // From -2 (silent) to 10 (loud)
      recognizer.addListener('volumechange', (event) => onLevel(Math.min(1, Math.max(0, event.value / 8)))),
      recognizer.addListener('speechend', onFinished),
      recognizer.addListener('error', (event) => {
        finish({ problem: event.error === 'not-allowed' ? 'blocked' : event.error === 'no-speech' || event.error === 'speech-timeout' ? 'silence' : 'failed' });
      }),
      recognizer.addListener('end', () => finish(heard.trim() ? { text: heard } : { problem: 'silence' })),
    );
    recognizer.start({
      lang: language,
      interimResults: true,
      maxAlternatives: 1,
      continuous: false,
      volumeChangeEventOptions: { enabled: true, intervalMillis: 100 },
    });
  };
  begin().catch(() => finish({ problem: 'failed' }));

  return {
    result,
    cancel: () => {
      cancelled = true;
      finish({ problem: 'silence' });
      try { recognizer?.abort(); } catch { /* it had not started */ }
    },
  };
};
