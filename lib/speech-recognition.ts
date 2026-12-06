export type BrowserSpeechRecognitionResult = Array<{ transcript: string }>;

export type BrowserSpeechRecognitionEvent = {
  results: BrowserSpeechRecognitionResult[];
};

export type BrowserSpeechRecognitionErrorEvent = {
  error: string;
};

export interface BrowserSpeechRecognition {
  lang: string;
  continuous: boolean;
  interimResults: boolean;
  onresult: ((event: BrowserSpeechRecognitionEvent) => void) | null;
  onerror: ((event: BrowserSpeechRecognitionErrorEvent) => void) | null;
  onend: (() => void) | null;
  start(): void;
  abort(): void;
}

type RecognitionConstructor = new () => BrowserSpeechRecognition;

export function getBrowserSpeechRecognition(): RecognitionConstructor | undefined {
  if (typeof window === "undefined") return undefined;
  const speechWindow = window as Window & {
    SpeechRecognition?: RecognitionConstructor;
    webkitSpeechRecognition?: RecognitionConstructor;
  };
  return speechWindow.SpeechRecognition ?? speechWindow.webkitSpeechRecognition;
}
