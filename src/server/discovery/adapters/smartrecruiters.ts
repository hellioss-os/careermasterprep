import "server-only";
import { z } from "zod";
import type { FeedPosting } from "@/lib/discovery/types";
import { SourceProblem } from "../http";
import { collect, dayOf, line, parseAnswer, plain, type Adapter } from "./shared";

/** Documented at https://developers.smartrecruiters.com/docs/posting-api */
const PAGE = 100;
const MAX_PAGES = 25;
const root = (board: string) => `https://api.smartrecruiters.com/v1/companies/${encodeURIComponent(board)}/postings`;
const answer = z.object({ totalFound: z.number(), content: z.array(z.unknown()) });
const label = z.object({ label: z.string().nullish() }).nullish();
const job = z.object({
  id: z.string().regex(/^[\w-]+$/),
  name: z.string().min(1),
  releasedDate: z.string().nullish(),
  location: z.object({ city: z.string().nullish(), region: z.string().nullish(), country: z.string().nullish(), fullLocation: z.string().nullish() }).nullish(),
  department: label,
  function: label,
  typeOfEmployment: label,
});
const custom = z.object({ customField: z.array(z.object({ fieldLabel: z.string().nullish(), valueLabel: z.string().nullish() })) });
/** Some employers list recruiting events here, and vacancies they do not advertise. They mark them in fields of their own. */
const isAdvertisedJob = (item: unknown) => {
  const fields = custom.safeParse(item);
  return !fields.success || !fields.data.customField.some((f) => (f.fieldLabel === "Type" && f.valueLabel === "Event") || f.valueLabel === "Private link only");
};
const detail = z.object({ jobAd: z.object({ sections: z.record(z.string(), z.unknown()) }) });
const section = z.object({ title: z.string().nullish(), text: z.string().nullish() });

export const smartrecruiters: Adapter = {
  name: "SmartRecruiters",
  async read({ board, only }, reader) {
    const items: unknown[] = [];
    /** Pages were left out, or came back shorter than the source says they are. */
    let cut = false;
    for (const country of only ?? [null]) {
      let got = 0;
      for (let page = 0; ; page++) {
        if (page === MAX_PAGES) {
          cut = true;
          break;
        }
        const query = new URLSearchParams({ limit: String(PAGE), offset: String(page * PAGE), ...(country && { country: country.toLowerCase() }) });
        const { totalFound, content } = parseAnswer(answer, await reader.json(`${root(board)}?${query}`));
        items.push(...content);
        got += content.length;
        if (!content.length || (page + 1) * PAGE >= totalFound) {
          cut ||= got < totalFound;
          break;
        }
      }
    }
    // It gives the same empty answer for a company that does not exist, so empty cannot mean "all closed".
    if (!items.length) throw new SourceProblem("The source lists no vacancies for this employer, or no longer knows it.");
    const result = collect(items.filter(isAdvertisedJob), job, (j): FeedPosting => {
      const { city, region, country, fullLocation } = j.location ?? {};
      const text = fullLocation || [city, region, country?.toUpperCase()].filter(Boolean).join(", ");
      return {
        externalId: j.id,
        title: line(j.name, 300)!,
        company: null,
        places: [{ text: text.replace(/(,\s*)+/g, ", "), country: country ?? null }],
        employmentType: line(j.typeOfEmployment?.label),
        department: line([...new Set([j.department?.label, j.function?.label].filter(Boolean))].join(", ")),
        url: `https://jobs.smartrecruiters.com/${encodeURIComponent(board)}/${j.id}`,
        description: null,
        postedOn: dayOf(j.releasedDate),
      };
    });
    return cut && result.ok ? { ...result, covers: null } : result;
  },
  async describe({ board }, posting, reader) {
    const { jobAd } = parseAnswer(detail, await reader.json(`${root(board)}/${posting.externalId}`));
    const parts = Object.values(jobAd.sections).flatMap((s) => {
      const parsed = section.safeParse(s);
      return parsed.success && parsed.data.text ? [`<h2>${parsed.data.title ?? ""}</h2>${parsed.data.text}`] : [];
    });
    return plain(parts.join("\n"));
  },
};
