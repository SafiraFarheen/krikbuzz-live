import { useCallback, useEffect, useRef, useState } from "react";

interface SpeechRecognitionInstance {
  lang: string;
  interimResults: boolean;
  maxAlternatives: number;
  start: () => void;
  stop: () => void;
  onresult: ((ev: { results: ArrayLike<ArrayLike<{ transcript: string }>> }) => void) | null;
  onerror: ((ev: { error: string }) => void) | null;
  onend: (() => void) | null;
}

type SpeechRecognitionCtor = new () => SpeechRecognitionInstance;

function getSpeechCtor(): SpeechRecognitionCtor | null {
  if (typeof window === "undefined") return null;
  const w = window as unknown as {
    SpeechRecognition?: SpeechRecognitionCtor;
    webkitSpeechRecognition?: SpeechRecognitionCtor;
  };
  return w.SpeechRecognition ?? w.webkitSpeechRecognition ?? null;
}

/** Bonus: Voice input hook for "Ask the match" using the Web Speech API. */
export function useVoiceInput(onTranscript: (text: string) => void) {
  const [supported] = useState<boolean>(() => Boolean(getSpeechCtor()));
  const [listening, setListening] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const recRef = useRef<SpeechRecognitionInstance | null>(null);

  useEffect(() => {
    return () => {
      try {
        recRef.current?.stop();
      } catch {
        // ignore
      }
    };
  }, []);

  const toggle = useCallback(() => {
    const Ctor = getSpeechCtor();
    if (!Ctor) {
      setError("Voice input isn't supported in this browser.");
      return;
    }

    if (listening && recRef.current) {
      recRef.current.stop();
      setListening(false);
      return;
    }

    setError(null);
    const recognition = new Ctor();
    recognition.lang = "en-IN";
    recognition.interimResults = false;
    recognition.maxAlternatives = 1;

    recognition.onresult = (event) => {
      const transcript = event.results?.[0]?.[0]?.transcript?.trim();
      if (transcript) onTranscript(transcript);
    };
    recognition.onerror = (event) => {
      setError(
        event.error === "not-allowed"
          ? "Microphone permission denied."
          : `Voice error: ${event.error}`
      );
      setListening(false);
    };
    recognition.onend = () => {
      setListening(false);
    };

    recRef.current = recognition;
    setListening(true);
    try {
      recognition.start();
    } catch {
      setListening(false);
      setError("Could not start microphone.");
    }
  }, [listening, onTranscript]);

  return { supported, listening, error, toggle };
}
