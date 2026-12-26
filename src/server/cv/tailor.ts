import "server-only";
import type { CvTemplate } from "@/lib/domain/preparation";
import type { TruthIssue } from "@/lib/domain/cv";
import { createVersion, type CvUser } from "./core";

export type TailoredCv = {
  cvVersionId: string;
  /** What the truth check found. Anything at level "block" stops export. */
  issues: TruthIssue[];
  /** Pages of the rendered PDF, or null when it could not be rendered. */
  pageCount: number | null;
  /** "rules" chose and ordered lines without changing words. "ai" also reworded some of them. */
  engine: "rules" | "ai";
};

/** Makes one CV version for one job from confirmed facts only. The signature is frozen; the CV worker owns the body. */
export async function createTailoredCv(user: CvUser, input: { jobId: string; name: string; template: CvTemplate }): Promise<TailoredCv> {
  const cvVersionId = await createVersion(user, { start: "facts", name: input.name, jobId: input.jobId, sourceId: null });
  return { cvVersionId, issues: [], pageCount: null, engine: "rules" };
}
