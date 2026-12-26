import { A4, type Page } from "@/lib/cv/page";
import { TEMPLATES } from "@/lib/cv/templates";
import type { CvTemplate } from "@/lib/domain/preparation";
import { runText } from "@/lib/cv/text";

/** The pages as the PDF will have them: the same lines at the same places. */
export function PagePreview({ pages, template }: { pages: Page[]; template: CvTemplate }) {
  const spec = TEMPLATES[template];
  const standard = template === "standard";
  return (
    <div className="flex flex-col gap-4">
      {pages.map((page, i) => (
        <svg
          key={i}
          role="img"
          aria-label={`Page ${i + 1} of ${pages.length}: ${page.lines.map((l) => runText(l.pieces)).join(". ").slice(0, 160)}`}
          viewBox={`0 0 ${A4.width} ${A4.height}`}
          className="block h-auto w-full rounded-sm border border-border bg-surface"
          style={{ fontFamily: "Arial, 'Liberation Sans', Helvetica, sans-serif" }}
        >
          {page.rules.map((r, n) => (
            <rect key={n} x={r.x1} y={r.y - r.width / 2} width={r.x2 - r.x1} height={r.width} fill={spec.rule.color} />
          ))}
          {page.lines.map((line, n) =>
            line.pieces.map((p, k) => {
              const fill = p.link ? spec.linkColor : standard ? (line.heading ? spec.rule.color : "#111111") : "#000000";
              return (
                <g key={`${n}-${k}`} fill={fill}>
                  <text
                    x={p.x}
                    y={line.y}
                    fontSize={p.size}
                    fontWeight={p.bold ? 700 : 400}
                    fontStyle={p.italic ? "italic" : undefined}
                    // The device may not have Arial. This keeps every piece as wide as it is in the file.
                    textLength={p.text.trim().length > 1 ? p.width : undefined}
                    lengthAdjust="spacingAndGlyphs"
                    style={{ whiteSpace: "pre" }}
                  >
                    {p.text}
                  </text>
                  {p.underline && <rect x={p.x} y={line.y + 1.1} width={p.width} height={p.bold && !p.link ? 1.05 : 0.7} />}
                </g>
              );
            }),
          )}
        </svg>
      ))}
    </div>
  );
}
