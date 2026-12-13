import type { Heard, Listen } from './recognizer.types';

// The browser's speech recognition: Chrome, Edge and Safari have it, Firefox does not. Browsers only allow the
// microphone on https pages and on localhost
type BrowserRecognition = {
  lang: string;
  interimResults: boolean;
  continuous: boolean;
  onresult: ((event: { results: ArrayLike<ArrayLike<{ transcript: string }>> }) => void) | null;
  onspeechstart: (() => void) | null;
  onspeechend: (() => void) | null;
  onerror: ((event: { error: string }) => void) | null;
  onend: (() => void) | null;
  start: () => void;
  abort: () => void;
};
const browser = globalThis as unknown as {
  SpeechRecognition?: new () => BrowserRecognition;
  webkitSpeechRecognition?: new () => BrowserRecognition;
  isSecureContext?: boolean;
};

export const canListen = () => Boolean(browser.isSecureContext && (browser.SpeechRecognition ?? browser.webkitSpeechRecognition));

export function prepareToListen(): void { /* browsers need no preparation */ }

export const listen: Listen = (language, { onPartial, onLevel, onFinished }) => {
  const Recognition = browser.SpeechRecognition ?? browser.webkitSpeechRecognition;
  let recognition: BrowserRecognition | null = null;
  let heard = '';

  const result = new Promise<Heard>((resolve) => {
    if (!Recognition) {
      resolve({ problem: 'failed' });
      return;
    }
    recognition = new Recognition();
    recognition.lang = language;
    recognition.interimResults = true;
    recognition.continuous = false;
    // Browsers don't say how loud the customer is, only that they are speaking
    recognition.onspeechstart = () => onLevel(0.7);
    recognition.onspeechend = () => { onLevel(0); onFinished(); };
    recognition.onresult = (event) => {
      heard = Array.from(event.results).map((part) => part[0].transcript).join(' ');
      onPartial(heard);
    };
    recognition.onerror = ({ error }) => {
      if (error === 'no-speech' || error === 'aborted') resolve({ problem: 'silence' });
      else resolve({ problem: error === 'not-allowed' || error === 'service-not-allowed' || error === 'audio-capture' ? 'blocked' : 'failed' });
    };
    recognition.onend = () => resolve(heard.trim() ? { text: heard } : { problem: 'silence' });
    try {
      recognition.start();
    } catch {
      resolve({ problem: 'failed' });
    }
  });

  return { result, cancel: () => recognition?.abort() };
};
