import "server-only";
import { z } from "zod";
import { collect, dayOf, line, parseAnswer, plain, webUrl, type Adapter } from "./shared";

/** Documented at https://www.arbeitnow.com/blog/job-board-api. Newest first, without an end, so only recent pages are read. */
const PAGES = 3;
const answer = z.object({ data: z.array(z.unknown()) });
const job = z.object({
  slug: z.string().min(1),
  company_name: z.string().min(1),
  title: z.string().min(1),
  description: z.string(),
  url: webUrl,
  location: z.string().nullish(),
  tags: z.array(z.string()).nullish(),
  job_types: z.array(z.string()).nullish(),
  created_at: z.number(),
});

export const arbeitnow: Adapter = {
  name: "Arbeitnow",
  async read(_, reader) {
    const items: unknown[] = [];
    for (let page = 1; page <= PAGES; page++) {
      const { data } = parseAnswer(answer, await reader.json(`https://www.arbeitnow.com/api/job-board-api?page=${page}`));
      items.push(...data);
      if (!data.length) break;
    }
    const result = collect(items, job, (j) => ({
      externalId: j.slug,
      title: line(j.title, 300)!,
      company: line(j.company_name),
      places: [{ text: j.location ?? "", country: null }],
      employmentType: line(j.job_types?.join(", ")),
      department: line(j.tags?.join(", ")),
      url: j.url,
      description: plain(j.description),
      postedOn: dayOf(j.created_at * 1000),
    }));
    if (!result.ok || result.covers === null) return result;
    // Older vacancies may simply be on a page that was not read.
    const oldest = result.postings.map((p) => p.postedOn).filter((d) => d !== null).sort()[0];
    return { ...result, covers: oldest ?? null };
  },
};
