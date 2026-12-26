import "server-only";
import type { SourceAdapter } from "@/lib/domain/discovery";
import type { Board, FeedResult } from "@/lib/discovery/types";
import { SourceProblem, type Reader } from "../http";
import { arbeitnow } from "./arbeitnow";
import { ashby } from "./ashby";
import { greenhouse } from "./greenhouse";
import { lever } from "./lever";
import type { Adapter } from "./shared";
import { smartrecruiters } from "./smartrecruiters";

export const adapters: Record<SourceAdapter, Adapter> = { greenhouse, lever, ashby, smartrecruiters, arbeitnow };

/** A board that fails is a result to show, not an error to throw. */
export async function readBoard(board: Board, reader: Reader): Promise<FeedResult> {
  try {
    return await adapters[board.adapter].read(board, reader);
  } catch (error) {
    if (error instanceof SourceProblem) return { ok: false, problem: error.message };
    console.error(`discovery: ${board.adapter}/${board.board} failed`, error instanceof Error ? error.name : "unknown");
    return { ok: false, problem: "Something went wrong while reading this source." };
  }
}
