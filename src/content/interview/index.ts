import "server-only";
import type { Script } from "@/lib/interview/script";
import { behavioural } from "./behavioural";
import { renyahRaya } from "./renyah-raya";

/** Every script a session can refer to. Never import this from a client component: it holds the solutions. */
export const SCRIPTS: readonly Script[] = [renyahRaya, behavioural];

export const getScript = (id: string): Script | undefined => SCRIPTS.find((s) => s.id === id);
