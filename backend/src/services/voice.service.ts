import path from 'path';
import type { AutomaticSpeechRecognitionPipeline } from '@huggingface/transformers';

// Turns a customer's spoken sentence into text with the Whisper speech model, running on this server: no outside
// service hears the recording, and nothing is stored. The model (about 80 MB) is downloaded once, on first use.
// VOICE_MODEL in backend/.env can name another one, e.g. onnx-community/whisper-tiny.en, which is faster but less exact
const MODEL = process.env.VOICE_MODEL || 'onnx-community/whisper-base.en';

export const SAMPLE_RATE = 16000;
export const MAX_SECONDS = 15;
// 16-bit samples, so two bytes each
export const MAX_BYTES = SAMPLE_RATE * MAX_SECONDS * 2;
// Anything shorter than a fifth of a second can't be a word
const MIN_BYTES = SAMPLE_RATE * 0.2 * 2;
// The model takes several hundred MB of memory, so it is let go when nobody has spoken for a while
const IDLE_MS = 15 * 60 * 1000;
const MAX_WAITING = 4;

export class VoiceInputError extends Error {}
export class VoiceBusyError extends Error {}

let model: Promise<AutomaticSpeechRecognitionPipeline> | null = null;
let idleTimer: NodeJS.Timeout | undefined;
// Sentences are worked out one at a time; a second one at once would only slow both down
let queue: Promise<unknown> = Promise.resolve();
let waiting = 0;

function loadModel(): Promise<AutomaticSpeechRecognitionPipeline> {
  if (!model) {
    const loading = (async () => {
      const { env, pipeline } = await import('@huggingface/transformers');
      env.cacheDir = path.join(__dirname, '../../.cache/voice');
      return pipeline('automatic-speech-recognition', MODEL, { dtype: 'q8', device: 'cpu' });
    })();
    model = loading;
    // A failed download is tried again next time
    loading.catch(() => { if (model === loading) model = null; });
  }
  clearTimeout(idleTimer);
  idleTimer = setTimeout(() => {
    const unused = model;
    model = null;
    unused?.then((loaded) => loaded.dispose()).catch(() => {});
  }, IDLE_MS);
  // Doesn't keep the process alive by itself
  idleTimer.unref();
  return model;
}

// Whisper writes "[BLANK_AUDIO]" or "(wind blowing)" for noise, and tends to hear "Thank you." or "you" in silence
function cleanUp(text: string): string {
  const words = text.replace(/\[[^\]]*\]|\([^)]*\)/g, ' ').replace(/\s+/g, ' ').trim();
  return /^(thank you|thanks for watching|you|\W*)[.!]?$/i.test(words) ? '' : words;
}

export const VoiceService = {
  // Starts loading the model ahead of the first sentence
  prepare(): void {
    loadModel().catch((error) => console.error('Could not load the speech model:', error));
  },

  // `audio` is raw sound: 16 kHz, one channel, 16-bit little-endian. An empty text means no words were heard
  async transcribe(audio: Buffer): Promise<string> {
    if (audio.length < MIN_BYTES || audio.length > MAX_BYTES || audio.length % 2 !== 0) {
      throw new VoiceInputError(`Send ${SAMPLE_RATE} Hz 16-bit mono sound of up to ${MAX_SECONDS} seconds`);
    }
    if (waiting >= MAX_WAITING) throw new VoiceBusyError('Voice recognition is busy. Please try again.');

    const samples = new Float32Array(audio.length / 2);
    for (let index = 0; index < samples.length; index++) samples[index] = audio.readInt16LE(index * 2) / 32768;

    waiting += 1;
    const work = queue.then(async () => {
      const transcriber = await loadModel();
      const result = await transcriber(samples);
      return cleanUp(Array.isArray(result) ? result.map((part) => part.text).join(' ') : result.text);
    });
    queue = work.catch(() => {});
    try {
      return await work;
    } finally {
      waiting -= 1;
    }
  },
};
