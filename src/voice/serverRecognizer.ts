import { AudioModule, requestRecordingPermissionsAsync, setAudioModeAsync } from 'expo-audio';
import { api } from '../api';
import { createSpeechCollector, SAMPLE_RATE, toSpeechSamples } from './endOfSpeech';
import type { Heard, Listen } from './recognizer.types';

export const canRecord = () => typeof AudioModule?.AudioStream === 'function';

// Records one sentence and has KrishiCart's own server turn it into words. The recording is not kept anywhere
export const listenOnServer: Listen = (_language, { onLevel, onFinished }) => {
  let finish: (outcome: Heard) => void = () => {};
  let over = false;
  let stopMicrophone = () => {};

  const result = new Promise<Heard>((resolve) => {
    finish = (outcome) => {
      over = true;
      stopMicrophone();
      resolve(outcome);
    };
  });

  const begin = async () => {
    const { granted } = await requestRecordingPermissionsAsync();
    if (over) return;
    if (!granted) return finish({ problem: 'blocked' });
    // iOS only records in this mode, and only speaks at full volume outside of it
    await setAudioModeAsync({ allowsRecording: true, playsInSilentMode: true });
    if (over) return;

    const collector = createSpeechCollector();
    const stream = new AudioModule.AudioStream({ sampleRate: SAMPLE_RATE, channels: 1, encoding: 'int16' });
    let recording = true;
    const subscription = stream.addListener('audioStreamBuffer', ({ data, sampleRate, channels }) => {
      if (!recording) return;
      const { level, state } = collector.add(toSpeechSamples(data, sampleRate, channels));
      onLevel(level);
      if (state === 'silence') finish({ problem: 'silence' });
      if (state !== 'finished') return;
      stopMicrophone();
      onFinished();
      api.transcribeVoice(collector.sound())
        .then((text) => finish(text ? { text } : { problem: 'silence' }))
        .catch(() => finish({ problem: 'failed' }));
    });
    stopMicrophone = () => {
      if (!recording) return;
      recording = false;
      onLevel(0);
      subscription.remove();
      stream.stop();
      stream.release();
      setAudioModeAsync({ allowsRecording: false, playsInSilentMode: true }).catch(() => {});
    };
    await stream.start();
  };
  begin().catch(() => finish({ problem: 'failed' }));

  return { result, cancel: () => finish({ problem: 'silence' }) };
};
