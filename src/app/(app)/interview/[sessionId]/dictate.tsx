"use client";
import { Mic, Square } from "lucide-react";
import { useEffect, useRef, useState, useSyncExternalStore } from "react";
import { Button } from "@/components/ui/button";
import { Dialog, DialogClose, DialogContent } from "@/components/ui/dialog";

type Recognition = {
  lang: string;
  continuous: boolean;
  interimResults: boolean;
  start(): void;
  stop(): void;
  abort(): void;
  onresult: ((event: { resultIndex: number; results: ArrayLike<ArrayLike<{ transcript: string }> & { isFinal: boolean }> }) => void) | null;
  onerror: ((event: { error: string }) => void) | null;
  onend: (() => void) | null;
};
type SpeechWindow = Window & { SpeechRecognition?: new () => Recognition; webkitSpeechRecognition?: new () => Recognition };

const engine = () => (window as SpeechWindow).SpeechRecognition ?? (window as SpeechWindow).webkitSpeechRecognition;
const never = () => () => {};
const CONSENT = "masterprep:dictation-explained";

/** The browser turns speech into text. This app gets the text only, in the answer box, and never the audio. */
export function Dictate({ onText, onProblem, disabled }: { onText: (text: string) => void; onProblem: (message: string | null) => void; disabled: boolean }) {
  const supported = useSyncExternalStore(never, () => Boolean(engine()), () => false);
  const [listening, setListening] = useState(false);
  const [explaining, setExplaining] = useState(false);
  const active = useRef<Recognition | null>(null);
  useEffect(() => () => active.current?.abort(), []);
  if (!supported) return null;

  const listen = () => {
    const recognition = new (engine()!)();
    recognition.lang = "en-US";
    recognition.continuous = true;
    recognition.interimResults = false;
    recognition.onresult = (event) => {
      for (let i = event.resultIndex; i < event.results.length; i++) {
        const result = event.results[i]!;
        if (result.isFinal) onText(result[0]!.transcript.trim());
      }
    };
    recognition.onerror = ({ error }) => {
      if (error === "aborted" || error === "no-speech") return;
      onProblem(
        error === "not-allowed" || error === "service-not-allowed"
          ? "Your browser blocked the microphone. Allow it in the site settings, or type your answer."
          : "Dictation stopped working. Your text is safe, and you can type the rest.",
      );
    };
    recognition.onend = () => setListening(false);
    active.current = recognition;
    onProblem(null);
    try {
      recognition.start();
      setListening(true);
    } catch {
      onProblem("Dictation could not start. You can type your answer.");
    }
  };
  const toggle = () => {
    if (listening) active.current?.stop();
    else if (localStorage.getItem(CONSENT)) listen();
    else setExplaining(true);
  };

  return (
    <>
      <Button variant="secondary" size="sm" onClick={toggle} disabled={disabled && !listening} aria-pressed={listening}>
        {listening ? <Square aria-hidden /> : <Mic aria-hidden />}
        {listening ? "Stop" : "Dictate"}
      </Button>
      <Dialog open={explaining} onOpenChange={setExplaining}>
        <DialogContent title="Speak your answer" description="Your browser turns your voice into text and puts it in the answer box, so you can edit it before you send it.">
          <p className="text-sm">
            Some browsers send the audio to a speech service of their own to do this, such as Google for Chrome or Apple for Safari. MasterPrep never receives or stores the audio. Only the text you send is saved.
          </p>
          <div className="flex flex-wrap gap-2">
            <Button
              onClick={() => {
                localStorage.setItem(CONSENT, "yes");
                setExplaining(false);
                listen();
              }}
            >
              Start dictating
            </Button>
            <DialogClose asChild>
              <Button variant="secondary">Keep typing</Button>
            </DialogClose>
          </div>
        </DialogContent>
      </Dialog>
    </>
  );
}
