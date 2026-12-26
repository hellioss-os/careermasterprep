import "server-only";
import { z } from "zod";
import { collect, dayOf, line, parseAnswer, plain, webUrl, type Adapter } from "./shared";

/** Documented at https://developers.ashbyhq.com/docs/public-job-posting-api */
const address = z.object({ postalAddress: z.object({ addressCountry: z.string().nullish() }).nullish() }).nullish();
const answer = z.object({ jobs: z.array(z.unknown()) });
const job = z.object({
  id: z.string().min(1),
  title: z.string().min(1),
  jobUrl: webUrl,
  descriptionHtml: z.string().nullish(),
  descriptionPlain: z.string().nullish(),
  publishedAt: z.string().nullish(),
  employmentType: z.string().nullish(),
  department: z.string().nullish(),
  team: z.string().nullish(),
  location: z.string().nullish(),
  address,
  secondaryLocations: z.array(z.object({ location: z.string().nullish(), address })).nullish(),
  /** Reached by link only, so the employer does not advertise it. */
  isListed: z.boolean().nullish(),
});

export const ashby: Adapter = {
  name: "Ashby",
  async read({ board }, reader) {
    const { jobs } = parseAnswer(answer, await reader.json(`https://api.ashbyhq.com/posting-api/job-board/${encodeURIComponent(board)}`));
    const listed = jobs.filter((j) => (j as { isListed?: unknown } | null)?.isListed !== false);
    return collect(listed, job, (j) => ({
      externalId: j.id,
      title: line(j.title, 300)!,
      company: null,
      places: [{ location: j.location, address: j.address }, ...(j.secondaryLocations ?? [])].map((l) => ({ text: l.location ?? "", country: l.address?.postalAddress?.addressCountry || null })),
      employmentType: line(j.employmentType?.replace(/(?<=[a-z])([A-Z])/g, (c) => ` ${c.toLowerCase()}`)),
      department: line([...new Set([j.department, j.team].filter(Boolean))].join(", ")),
      url: j.jobUrl,
      description: plain(j.descriptionHtml || j.descriptionPlain || ""),
      postedOn: dayOf(j.publishedAt),
    }));
  },
};
