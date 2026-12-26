import { Exhibit } from "@/components/ui/page";
import type { ExhibitData, ExhibitRow } from "@/lib/interview/script";
import { cn } from "@/lib/utils";

const show = (n: number, { digits = 0, suffix = "" }: ExhibitRow) =>
  n.toLocaleString("en-US", { minimumFractionDigits: digits, maximumFractionDigits: digits }) + suffix;

export function DataExhibit({ exhibit }: { exhibit: ExhibitData }) {
  const bars = exhibit.barColumn;
  const longest = bars === undefined ? 0 : Math.max(...exhibit.groups.flatMap((g) => g.rows.filter((r) => !r.total).map((r) => r.values[bars]!)));
  return (
    <Exhibit title={exhibit.title} source="MasterPrep, made-up figures for a fictional company">
      <table className="w-full border-collapse text-sm">
        <thead>
          <tr className="border-b border-border text-text-muted">
            {exhibit.columns.map((c, i) => (
              <th key={c} scope="col" className={cn("py-2 align-bottom font-semibold", i === 0 ? "pr-2 text-left" : "pl-3 text-right")}>
                {c}
              </th>
            ))}
          </tr>
        </thead>
        {exhibit.groups.map((group, g) => (
          <tbody key={group.label ?? g}>
            {group.label && (
              <tr>
                <th scope="rowgroup" colSpan={exhibit.columns.length} className="pt-3 pb-1 text-left text-xs font-semibold text-text-muted">
                  {group.label}
                </th>
              </tr>
            )}
            {group.rows.map((row) => (
              <tr key={row.label} className={cn("border-b border-border last:border-b-0", row.total && "font-semibold")}>
                <th scope="row" className={cn("py-1.5 pr-2 text-left", row.total ? "font-semibold" : "font-normal")}>
                  {row.label}
                  {bars !== undefined && !row.total && <span aria-hidden className="mt-1 block h-2 rounded-sm bg-accent" style={{ width: `${(row.values[bars]! / longest) * 100}%` }} />}
                </th>
                {row.values.map((n, i) => (
                  <td key={exhibit.columns[i + 1]} className="py-1.5 pl-3 text-right align-top tabular-nums">
                    {show(n, row)}
                  </td>
                ))}
              </tr>
            ))}
          </tbody>
        ))}
      </table>
      {bars !== undefined && <p className="pt-2 text-xs text-text-muted">Bars show {exhibit.columns[bars + 1]!.toLowerCase().replace("rp", "Rp")}.</p>}
      {exhibit.note && <p className="pt-2 text-xs text-text-muted">{exhibit.note}</p>}
    </Exhibit>
  );
}
