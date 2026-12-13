export const SAMPLE_RATE = 16000;

// The server takes at most 15 seconds
const MAX_SECONDS = 14;
// Long enough to think of the next product in a list, short enough to feel quick
const PAUSE_SECONDS = 1.1;
const GIVE_UP_SECONDS = 8;
// Kept from before the first loud moment, so the start of the first word isn't cut off
const LEAD_IN_SECONDS = 0.4;
// Shorter noises, such as a cough or a tap, aren't speech
const MIN_SPEECH_SECONDS = 0.2;

// Collects microphone sound and notices when the customer starts and stops speaking. "Loud" is measured against the
// quietest sound so far, so it works in a silent room and next to a running pump
export function createSpeechCollector() {
  let chunks: Float32Array[] = [];
  let kept = 0;
  let total = 0;
  let loud = 0;
  let quiet = 0;
  let speaking = false;
  let background = Infinity;

  return {
    // Takes 16 kHz samples; says how loud they are (0 to 1) and whether to go on, stop because the sentence is
    // finished, or give up because nobody spoke
    add(samples: Float32Array): { level: number; state: 'listening' | 'finished' | 'silence' } {
      const length = samples.length;
      if (length === 0) return { level: 0, state: 'listening' };
      let sum = 0;
      for (let index = 0; index < length; index++) sum += samples[index] * samples[index];
      const volume = Math.sqrt(sum / length);
      // Creeps up slowly, so a noise that starts later becomes part of the background too
      background = Math.min(volume, background * (1 + (0.15 * length) / SAMPLE_RATE));
      const isLoud = volume > Math.max(0.012, Math.min(background * 2.5, 0.12));

      chunks.push(samples);
      kept += length;
      total += length;
      if (isLoud) {
        loud += length;
        quiet = 0;
        if (loud >= MIN_SPEECH_SECONDS * SAMPLE_RATE) speaking = true;
      } else {
        quiet += length;
        if (!speaking && quiet >= 0.3 * SAMPLE_RATE) loud = 0;
      }
      while (!speaking && chunks.length > 1 && kept - chunks[0].length >= (LEAD_IN_SECONDS + MIN_SPEECH_SECONDS) * SAMPLE_RATE) kept -= chunks.shift()!.length;

      const level = Math.min(1, volume * 7);
      if (speaking && (quiet >= PAUSE_SECONDS * SAMPLE_RATE || kept >= MAX_SECONDS * SAMPLE_RATE)) return { level, state: 'finished' };
      if (!speaking && total >= GIVE_UP_SECONDS * SAMPLE_RATE) return { level, state: 'silence' };
      return { level, state: 'listening' };
    },

    // The sentence as 16-bit samples, the form the server takes
    sound(): Uint8Array {
      const limit = Math.min(kept, MAX_SECONDS * SAMPLE_RATE);
      const bytes = new DataView(new ArrayBuffer(limit * 2));
      let at = 0;
      for (const chunk of chunks) {
        for (let index = 0; index < chunk.length && at < limit; index++, at++) {
          bytes.setInt16(at * 2, Math.max(-1, Math.min(1, chunk[index])) * 32767, true);
        }
      }
      chunks = [];
      return new Uint8Array(bytes.buffer);
    },
  };
}

// Any microphone format into 16 kHz, one channel. Each new sample is the average of the ones it replaces
export function toSpeechSamples(data: ArrayBuffer, sampleRate: number, channels: number): Float32Array {
  const source = new Int16Array(data, 0, data.byteLength >> 1);
  const frames = Math.floor(source.length / channels);
  const step = sampleRate / SAMPLE_RATE;
  const samples = new Float32Array(Math.floor(frames / step));
  for (let index = 0; index < samples.length; index++) {
    const from = Math.floor(index * step);
    const to = Math.min(frames, Math.max(from + 1, Math.floor((index + 1) * step)));
    let sum = 0;
    for (let frame = from; frame < to; frame++) for (let channel = 0; channel < channels; channel++) sum += source[frame * channels + channel];
    samples[index] = sum / ((to - from) * channels) / 32768;
  }
  return samples;
}
