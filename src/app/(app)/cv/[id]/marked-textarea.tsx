"use client";
import { Bold } from "lucide-react";
import { useRef } from "react";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/field";
import { toggleBold } from "@/lib/cv/text";

type Props = Omit<React.ComponentProps<"textarea">, "onChange" | "value"> & { value: string; maxLength: number; what: string; onText: (text: string) => void };

/** A text box with one button that puts `**` around the selected words. */
export function MarkedTextarea({ value, maxLength, what, onText, ...props }: Props) {
  const box = useRef<HTMLTextAreaElement>(null);
  const bold = () => {
    const el = box.current;
    if (!el) return;
    const next = toggleBold(value, el.selectionStart, el.selectionEnd);
    el.focus();
    if (next.text === value || next.text.length > maxLength) return;
    onText(next.text);
    // The box gets its new text on the next frame, and the selection has to be set after that.
    requestAnimationFrame(() => el.setSelectionRange(next.from, next.to));
  };
  return (
    <div className="flex w-full min-w-0 flex-col">
      <Textarea
        ref={box}
        value={value}
        maxLength={maxLength}
        onChange={(e) => onText(e.target.value)}
        onKeyDown={(e) => {
          if ((e.ctrlKey || e.metaKey) && !e.altKey && e.key.toLowerCase() === "b") {
            e.preventDefault();
            bold();
          }
        }}
        {...props}
      />
      <Button variant="ghost" size="sm" className="self-start" aria-label={`Bold the selected words in ${what}`} onMouseDown={(e) => e.preventDefault()} onClick={bold}>
        <Bold aria-hidden />
        Bold
      </Button>
    </div>
  );
}
