"use client";
import { Pause, Play } from "lucide-react";
import { useEffect, useState } from "react";
import { Button } from "@/components/ui/button";

const clock = (s: number) => `${Math.floor(s / 60)}:${String(s % 60).padStart(2, "0")}`;

/** Counts up on this screen only. Nothing about time is saved or scored. */
export function Stopwatch({ autoStart = false, label }: { autoStart?: boolean; label: string }) {
  const [seconds, setSeconds] = useState(0);
  const [running, setRunning] = useState(autoStart);
  useEffect(() => {
    if (!running) return;
    const timer = setInterval(() => setSeconds((s) => s + 1), 1000);
    return () => clearInterval(timer);
  }, [running]);
  const Icon = running ? Pause : Play;
  return (
    <div className="flex items-center gap-1 text-sm">
      <span className="text-text-muted">{label}</span>
      <span className="font-semibold tabular-nums">{clock(seconds)}</span>
      <Button size="icon" variant="ghost" onClick={() => setRunning(!running)} aria-label={running ? "Pause the timer" : "Start the timer"}>
        <Icon aria-hidden />
      </Button>
    </div>
  );
}
