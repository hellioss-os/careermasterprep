import { SOURCE_ADAPTERS, type SourceAdapter } from "@/lib/domain/discovery";

/**
 * Which systems could take an application from this app through an official way in. None is on: each needs the
 * employer's own credentials. Turning one on takes a real integration, not a change of this list.
 */
export const SUBMISSION_CAPABILITIES: Record<SourceAdapter, { name: string; enabled: false; needs: string }> = {
  greenhouse: { name: "Greenhouse", enabled: false, needs: "an application key that belongs to the employer" },
  lever: { name: "Lever", enabled: false, needs: "a posting key that belongs to the employer" },
  ashby: { name: "Ashby", enabled: false, needs: "an application key that belongs to the employer" },
  smartrecruiters: { name: "SmartRecruiters", enabled: false, needs: "a partner agreement and the employer's consent" },
  arbeitnow: { name: "Arbeitnow", enabled: false, needs: "nothing we could use, because it only lists jobs" },
  careers: { name: "the employer's own website", enabled: false, needs: "an agreement with each employer" },
  search: { name: "a job board", enabled: false, needs: "an agreement with the job board" },
};
export const SYSTEMS = SOURCE_ADAPTERS.map((adapter) => ({ adapter, ...SUBMISSION_CAPABILITIES[adapter] }));

/** Only a web address may become a link. */
export function employerPage(url: string | null): string | null {
  try {
    return url && /^https?:$/.test(new URL(url).protocol) ? url : null;
  } catch {
    return null;
  }
}
