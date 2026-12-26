import { z } from "zod";

export const postingIdSchema = z.object({ postingId: z.uuid() });
