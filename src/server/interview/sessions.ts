import "server-only";
import { and, asc, desc, eq, sql } from "drizzle-orm";
import { applications, db, interviewFeedback, interviewSessions, interviewTurns, type InterviewFeedback } from "@/db";
import { getScript } from "@/content/interview";
import { UserError } from "@/lib/errors";
import { respond, startInterview, type Reply } from "@/lib/interview/engine";
import { criteriaOf, scoreInterview, type Feedback } from "@/lib/interview/feedback";
import { practiceStateSchema, type ExhibitData, type PracticeState, type Script } from "@/lib/interview/script";
import { runAI } from "@/lib/ai";
import { getOwnedApplication } from "@/server/applications/core";

/** Everything the browser gets about a session. Built from what was said and disclosed, never from the script or the state. */
export type SessionView = {
  id: string;
  kind: "case" | "behavioral";
  title: string;
  active: boolean;
  minutes: number;
  steps: string[];
  /** Index in `steps`. */
  step: number;
  hintsUsed: number;
  turns: { position: number; role: "interviewer" | "candidate"; content: string; exhibitId: string | null }[];
  exhibits: ExhibitData[];
};

type Loaded = { session: typeof interviewSessions.$inferSelect; script: Script; state: PracticeState; turns: SessionView["turns"] };

const GONE = "That interview no longer exists.";

async function load(userId: string, sessionId: string): Promise<Loaded | null> {
  const [[session], turns] = await Promise.all([
    db()
      .select()
      .from(interviewSessions)
      .where(and(eq(interviewSessions.id, sessionId), eq(interviewSessions.userId, userId))),
    db()
      .select({ position: interviewTurns.position, role: interviewTurns.role, content: interviewTurns.content, exhibitId: interviewTurns.exhibitId })
      .from(interviewTurns)
      .where(and(eq(interviewTurns.sessionId, sessionId), eq(interviewTurns.userId, userId)))
      .orderBy(asc(interviewTurns.position)),
  ]);
  const script = session && getScript(session.scriptId);
  if (!session || !script) return null;
  return { session, script, state: practiceStateSchema.parse(session.state), turns };
}

function toView({ session, script, state, turns }: Loaded): SessionView {
  return {
    id: session.id,
    kind: session.kind,
    title: script.title,
    active: session.status === "active",
    minutes: script.minutes,
    steps: script.steps.map((s) => s.label),
    step: state.step,
    hintsUsed: state.log.filter((e) => e.kind === "hint").length,
    turns,
    exhibits: script.exhibits.filter((e) => state.disclosedExhibits.includes(e.id)),
  };
}

export async function getSessionView(userId: string, sessionId: string): Promise<SessionView | null> {
  const loaded = await load(userId, sessionId);
  return loaded && toView(loaded);
}

export async function createSession(userId: string, input: { scriptId: string; applicationId?: string | null }): Promise<string> {
  const script = getScript(input.scriptId);
  if (!script) throw new UserError("That practice interview no longer exists.");
  const applicationId = input.applicationId ?? null;
  if (applicationId && !(await getOwnedApplication(userId, applicationId))) throw new UserError("That application no longer exists.");
  const id = crypto.randomUUID();
  const { state, replies } = startInterview(script);
  await db().batch([
    db().insert(interviewSessions).values({ id, userId, applicationId, kind: script.kind, scriptId: script.id, engine: "rules", state }),
    db()
      .insert(interviewTurns)
      .values(replies.map((r, position) => ({ ...r, sessionId: id, userId, position, role: "interviewer" as const }))),
  ]);
  return id;
}

export type SubmitResult = { view: SessionView; saved: boolean };

/**
 * Saves an answer and the reply to it. `after` is the last turn the browser had seen. When the
 * session has already moved past it, nothing is written: `saved` is true for a repeat of the same
 * answer, and false when another tab said something else.
 */
export async function submitAnswer(userId: string, input: { sessionId: string; after: number; content: string }): Promise<SubmitResult> {
  const loaded = await load(userId, input.sessionId);
  if (!loaded) throw new UserError(GONE);
  const last = loaded.turns.at(-1)?.position ?? -1;
  if (loaded.session.status !== "active" || last !== input.after) return settle(loaded, input);

  const earlier = loaded.turns.filter((t) => t.role === "candidate");
  const turn = { position: last + 1, content: input.content };
  const outcome = respond(loaded.script, loaded.state, earlier, turn);
  const added: SessionView["turns"] = [
    { ...turn, role: "candidate", exhibitId: null },
    ...outcome.replies.map((r: Reply, i) => ({ ...r, position: last + 2 + i, role: "interviewer" as const })),
  ];
  const feedback = outcome.completed ? scoreInterview(loaded.script, outcome.state, [...earlier, turn]) : null;

  const rows = sql.join(
    added.map((t) => sql`(${t.position}::int, ${t.role}::turn_role, ${t.content}::text, ${t.exhibitId}::text)`),
    sql`, `,
  );
  // The update locks the session, and the log length proves nobody answered since we read it. So two tabs
  // or a double click cannot both write. The primary key on session and position is the second guard.
  const write = db().execute(sql`
    with moved as (
      update ${interviewSessions}
      set state = ${JSON.stringify(outcome.state)}::jsonb, updated_at = now(),
        status = ${outcome.completed ? "completed" : "active"}::session_status,
        completed_at = ${outcome.completed ? sql`now()` : sql`null`}
      where id = ${input.sessionId} and user_id = ${userId} and status = 'active'
        and jsonb_array_length(state->'log') = ${loaded.state.log.length}
      returning id
    )
    insert into ${interviewTurns} (session_id, user_id, position, role, content, exhibit_id)
    select moved.id, ${userId}::uuid, t.position, t.role, t.content, t.exhibit_id
    from moved, (values ${rows}) as t(position, role, content, exhibit_id)
    returning position
  `);
  const [written] = feedback ? await db().batch([write, saveRuleFeedback(userId, input.sessionId, feedback)]) : [await write];
  const after = await load(userId, input.sessionId);
  if (!after) throw new UserError(GONE);
  return written.rows.length ? { view: toView(after), saved: true } : settle(after, input);
}

function settle(loaded: Loaded, input: { after: number; content: string }): SubmitResult {
  const next = loaded.turns.find((t) => t.position === input.after + 1);
  return { view: toView(loaded), saved: next?.role === "candidate" && next.content === input.content };
}

/** Writes only for a session that is completed, and never over existing feedback. */
const saveRuleFeedback = (userId: string, sessionId: string, { overall, summary, scores }: Feedback) =>
  db().execute(sql`
    insert into ${interviewFeedback} (session_id, user_id, engine, overall, summary, scores)
    select id, user_id, 'rules', ${overall}, ${summary}, ${JSON.stringify(scores)}::jsonb
    from ${interviewSessions}
    where id = ${sessionId} and user_id = ${userId} and status = 'completed'
    on conflict (session_id) do nothing
  `);

/** Ends a session early. Doing it twice is harmless. */
export async function finishSession(userId: string, sessionId: string): Promise<void> {
  for (let attempt = 0; attempt < 3; attempt++) {
    const loaded = await load(userId, sessionId);
    if (!loaded) throw new UserError(GONE);
    if (loaded.session.status !== "active") return;
    const feedback = scoreInterview(loaded.script, loaded.state, loaded.turns.filter((t) => t.role === "candidate"));
    const close = db()
      .update(interviewSessions)
      .set({ status: "completed", completedAt: new Date(), updatedAt: new Date() })
      .where(
        and(
          eq(interviewSessions.id, sessionId),
          eq(interviewSessions.userId, userId),
          eq(interviewSessions.status, "active"),
          sql`jsonb_array_length(${interviewSessions.state}->'log') = ${loaded.state.log.length}`,
        ),
      )
      .returning({ id: interviewSessions.id });
    const [closed] = feedback ? await db().batch([close, saveRuleFeedback(userId, sessionId, feedback)]) : [await close];
    if (closed.length) return;
  }
  throw new UserError("This interview has just changed. Reload the page to see the latest.");
}

export type SessionResults = {
  feedback: InterviewFeedback | null;
  notReached: string[];
  limits: string;
  modelAnswer: Script["modelAnswer"];
  provenance: string;
  scriptId: string;
  applicationId: string | null;
};

/** Feedback and the model answer. Null until the session is finished. */
export async function getSessionResults(userId: string, sessionId: string): Promise<SessionResults | null> {
  const [loaded, [feedback]] = await Promise.all([
    load(userId, sessionId),
    db()
      .select()
      .from(interviewFeedback)
      .where(and(eq(interviewFeedback.sessionId, sessionId), eq(interviewFeedback.userId, userId))),
  ]);
  if (!loaded || loaded.session.status === "active") return null;
  const { script, session } = loaded;
  const scored = new Set(feedback?.scores.map((s) => s.criterion));
  return {
    feedback: feedback ?? null,
    notReached: criteriaOf(script).map((c) => c.name).filter((name) => !scored.has(name)),
    limits: script.limits,
    modelAnswer: script.modelAnswer,
    provenance: script.provenance,
    scriptId: script.id,
    applicationId: session.applicationId,
  };
}

/** Replaces rule-based feedback with AI feedback. When AI does not answer, the old feedback stays. */
export async function requestAIFeedback(userId: string, sessionId: string): Promise<{ replaced: boolean; message: string | null }> {
  const loaded = await load(userId, sessionId);
  if (!loaded) throw new UserError(GONE);
  if (loaded.session.status === "active") throw new UserError("Finish the interview first.");
  if (!loaded.turns.some((t) => t.role === "candidate")) throw new UserError("There are no answers to give feedback on.");
  const criteria = criteriaOf(loaded.script);
  const result = await runAI(userId, "score_interview", (ai) =>
    ai.scoreInterview({ kind: loaded.script.kind, criteria, transcript: loaded.turns.map(({ position, role, content }) => ({ position, role, content })) }),
  );
  if (result.status !== "ok") return { replaced: false, message: result.message };
  const names = new Set(criteria.map((c) => c.name));
  const scores = result.data.scores.filter((s) => names.has(s.criterion));
  if (scores.length === 0) return { replaced: false, message: "The AI gave an answer that failed our checks, so it was thrown away. Try again." };
  // Averaged here from the scores that passed the checks, so the total never rests on one that did not.
  const overall = Math.round((10 * scores.reduce((sum, s) => sum + s.score, 0)) / scores.length) / 10;
  const values = { engine: "ai" as const, model: result.model, overall, summary: result.data.summary, scores };
  await db()
    .insert(interviewFeedback)
    .values({ sessionId, userId, ...values })
    .onConflictDoUpdate({ target: interviewFeedback.sessionId, set: { ...values, createdAt: new Date() }, setWhere: eq(interviewFeedback.userId, userId) });
  return { replaced: true, message: null };
}

export type SessionSummary = {
  id: string;
  kind: "case" | "behavioral";
  name: string;
  active: boolean;
  createdAt: Date;
  answers: number;
  application: { id: string; label: string } | null;
  feedback: { overall: number; engine: "ai" | "rules" | "demo"; model: string | null; areas: number; totalAreas: number; scores: InterviewFeedback["scores"] } | null;
};

export async function listSessions(userId: string): Promise<SessionSummary[]> {
  const rows = await db()
    .select({ session: interviewSessions, feedback: interviewFeedback, company: applications.company, roleTitle: applications.roleTitle })
    .from(interviewSessions)
    .leftJoin(interviewFeedback, eq(interviewFeedback.sessionId, interviewSessions.id))
    .leftJoin(applications, and(eq(applications.id, interviewSessions.applicationId), eq(applications.userId, userId)))
    .where(eq(interviewSessions.userId, userId))
    .orderBy(desc(interviewSessions.createdAt))
    .limit(50);
  return rows.flatMap(({ session, feedback, company, roleTitle }) => {
    const script = getScript(session.scriptId);
    const state = practiceStateSchema.safeParse(session.state);
    if (!script || !state.success) return [];
    return {
      id: session.id,
      kind: session.kind,
      name: script.name,
      active: session.status === "active",
      createdAt: session.createdAt,
      answers: state.data.log.filter((e) => e.kind !== "hint").length,
      application: session.applicationId && company ? { id: session.applicationId, label: `${roleTitle} at ${company}` } : null,
      feedback: feedback && {
        overall: feedback.overall,
        engine: feedback.engine,
        model: feedback.model,
        areas: feedback.scores.length,
        totalAreas: criteriaOf(script).length,
        scores: feedback.scores,
      },
    };
  });
}
