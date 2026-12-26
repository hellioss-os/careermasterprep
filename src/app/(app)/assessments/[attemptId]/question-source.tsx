import type { OpenQuestion } from "@/lib/assessments/types";
import { cn } from "@/lib/utils";

/** The passage or table a question refers to. */
export function QuestionSource({ question: { passage, table } }: { question: OpenQuestion }) {
  if (passage) return <p className="max-w-prose border-l-4 border-border pl-4">{passage}</p>;
  if (!table) return null;
  return (
    <table className="w-full max-w-2xl border-collapse text-sm">
      <caption className="pb-2 text-left font-semibold">{table.title}</caption>
      <thead>
        <tr className="border-b border-border text-text-muted">
          {table.columns.map((c, i) => (
            <th key={c} scope="col" className={cn("py-2 align-bottom font-semibold", i === 0 ? "pr-2 text-left" : "pl-3 text-right")}>
              {c}
            </th>
          ))}
        </tr>
      </thead>
      <tbody>
        {table.rows.map((row) => (
          <tr key={row.label} className="border-b border-border">
            <th scope="row" className="py-2 pr-2 text-left font-normal">
              {row.label}
            </th>
            {row.values.map((n, i) => (
              <td key={table.columns[i + 1]} className="py-2 pl-3 text-right tabular-nums">
                {n.toLocaleString("en-US", { minimumFractionDigits: table.rows.some((r) => !Number.isInteger(r.values[i])) ? 2 : 0 })}
              </td>
            ))}
          </tr>
        ))}
      </tbody>
    </table>
  );
}
