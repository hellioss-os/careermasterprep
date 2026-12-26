import "server-only";
import type { AssessmentSet } from "@/lib/assessments/types";
import { numerical } from "./numerical";
import { verbalLogical } from "./verbal-logical";

/** Never import this from a client component: it holds the answers. */
export const SETS: readonly AssessmentSet[] = [numerical, verbalLogical];

export const getSet = (id: string): AssessmentSet | undefined => SETS.find((s) => s.id === id);
