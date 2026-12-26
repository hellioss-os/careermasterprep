import "server-only";
import { z } from "zod";
import { collect, dayOf, line, parseAnswer, plain, webUrl, type Adapter } from "./shared";

/** Documented at https://github.com/lever/postings-api */
const job = z.object({
  id: z.string().min(1),
  text: z.string().min(1),
  hostedUrl: webUrl,
  createdAt: z.number().nullish(),
  country: z.string().nullish(),
  categories: z
    .object({ location: z.string().nullish(), allLocations: z.array(z.string()).nullish(), commitment: z.string().nullish(), department: z.string().nullish(), team: z.string().nullish() })
    .nullish(),
  description: z.string().nullish(),
  lists: z.array(z.object({ text: z.string(), content: z.string() })).nullish(),
  additional: z.string().nullish(),
});

export const lever: Adapter = {
  name: "Lever",
  async read({ board }, reader) {
    const jobs = parseAnswer(z.array(z.unknown()), await reader.json(`https://api.lever.co/v0/postings/${encodeURIComponent(board)}?mode=json`));
    return collect(jobs, job, (j) => {
      const all = j.categories?.allLocations?.length ? j.categories.allLocations : [j.categories?.location ?? ""];
      const html = [j.description, ...(j.lists ?? []).map((l) => `<h3>${l.text}</h3><ul>${l.content}</ul>`), j.additional].filter(Boolean).join("\n");
      return {
        externalId: j.id,
        title: line(j.text, 300)!,
        company: null,
        // The country field belongs to the first location only.
        places: all.map((text, i) => ({ text, country: i === 0 ? (j.country ?? null) : null })),
        employmentType: line(j.categories?.commitment),
        department: line([j.categories?.department, j.categories?.team].filter(Boolean).join(", ")),
        url: j.hostedUrl,
        description: plain(html),
        postedOn: dayOf(j.createdAt),
      };
    });
  },
};
