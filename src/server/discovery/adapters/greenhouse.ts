import "server-only";
import { z } from "zod";
import { countriesOf } from "@/lib/discovery/countries";
import { collect, dayOf, line, parseAnswer, plain, webUrl, type Adapter } from "./shared";

/** Documented at https://developers.greenhouse.io/job-board.html */
const answer = z.object({ jobs: z.array(z.unknown()) });
const job = z.object({
  id: z.number(),
  title: z.string().min(1),
  absolute_url: webUrl,
  content: z.string(),
  first_published: z.string().nullish(),
  location: z.object({ name: z.string().nullish() }).nullish(),
  departments: z.array(z.object({ name: z.string().nullish() })).nullish(),
  offices: z.array(z.object({ name: z.string().nullish(), location: z.string().nullish() })).nullish(),
});

export const greenhouse: Adapter = {
  name: "Greenhouse",
  async read({ board }, reader) {
    const { jobs } = parseAnswer(answer, await reader.json(`https://boards-api.greenhouse.io/v1/boards/${encodeURIComponent(board)}/jobs?content=true`));
    return collect(jobs, job, (j) => {
      const stated = [{ text: j.location?.name ?? "", country: null }];
      // "Hybrid" or "In office" says nothing, and then the offices of the vacancy do.
      const offices = (j.offices ?? []).map((o) => ({ text: o.location || o.name || "", country: null }));
      return {
        externalId: String(j.id),
        title: line(j.title, 300)!,
        company: null,
        places: countriesOf(stated).length ? stated : [...stated, ...offices],
        employmentType: null,
        department: line(j.departments?.map((d) => d.name).filter(Boolean).join(", ")),
        url: j.absolute_url,
        description: plain(j.content),
        postedOn: dayOf(j.first_published),
      };
    });
  },
};
