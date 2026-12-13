// Why listening ended without words: nothing was said, the microphone is blocked, or recognition failed (e.g. no internet)
export type ListenProblem = 'silence' | 'blocked' | 'failed';
export type Heard = { text: string } | { problem: ListenProblem };

export type ListenEvents = {
  // The words so far, on devices that work them out while the customer speaks
  onPartial: (text: string) => void;
  // How loud the customer is, 0 to 1, so the window can show it hears them
  onLevel: (level: number) => void;
  // The customer has finished speaking and the words are being worked out
  onFinished: () => void;
};

export type Listening = { result: Promise<Heard>; cancel: () => void };
export type Listen = (language: string, events: ListenEvents) => Listening;
