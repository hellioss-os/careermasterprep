import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { z } from "zod";
import { EngineBadge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { EmptyState, Exhibit, Notice, PageHeader } from "@/components/ui/page";
import { SCRIPTS } from "@/content/interview";
import { requireUser } from "@/lib/auth/user";
import { formatDateTime } from "@/lib/dates";
import { highlights } from "@/lib/interview/feedback";
import { plural } from "@/lib/utils";
import { getOwnedApplication } from "@/server/applications/core";
import { listSessions, type SessionSummary } from "@/server/interview/sessions";
import { StartButton } from "./start-button";

export const metadata: Metadata = { title: "Interview practice" };

function headline(sessions: SessionSummary[]): string {
  const open = sessions.filter((s) => s.active).length;
  if (open === 1) return "One interview is waiting for you to finish it";
  if (open > 1) return `${open} interviews are waiting for you to finish them`;
  const last = sessions.find((s) => s.feedback);
  if (last?.feedback) return `Your last interview shows ${highlights(last.feedback.scores).priority.criterion.toLowerCase()} is the next thing to practise`;
  return "Practise a case or a behavioural interview before the real one";
}

const ABOUT = {
  case: "A business problem in six steps, with tables to read and two calculations. Data appears when you ask for it or reach that step.",
  behavioral: "Six questions about things you have done, each with one follow-up at most.",
};

export default async function InterviewPage({ searchParams }: { searchParams: Promise<{ application?: string | string[] }> }) {
  const [user, { application: asked }] = await Promise.all([requireUser(), searchParams]);
  const applicationId = z.uuid().safeParse(asked).data;
  if (asked && !applicationId) notFound();
  const [application, sessions] = await Promise.all([applicationId ? getOwnedApplication(user.id, applicationId) : null, listSessions(user.id)]);
  if (applicationId && !application) notFound();
  const open = sessions.filter((s) => s.active);
  const past = sessions.filter((s) => !s.active);
  const when = (s: SessionSummary) => formatDateTime(s.createdAt, user.profile.timeZone);

  return (
    <>
      <PageHeader title={headline(sessions)} lead="The interviewer follows a fixed script written by MasterPrep, and fixed rules score your answers. No AI takes part. Please answer in English." />
      {application && (
        <Notice title={`Practising for ${application.roleTitle} at ${application.company}`}>
          <p>
            The interviews are the same for every company. New sessions will be linked to this application.{" "}
            <Link href="/interview" className="font-semibold text-accent-strong underline">
              Practise without a link
            </Link>
          </p>
        </Notice>
      )}
      {open.length > 0 && (
        <Exhibit title="Not finished yet" flush>
          <ul className="divide-y divide-border">
            {open.map((s) => (
              <li key={s.id} className="flex flex-wrap items-center justify-between gap-3 px-4 py-3 lg:px-6">
                <div className="min-w-0">
                  <p className="font-semibold">{s.name}</p>
                  <p className="text-sm text-text-muted">
                    Started {when(s)}. {s.answers === 0 ? "No answers yet." : `${plural(s.answers, "answer")} saved.`}
                  </p>
                  {s.application && <p className="text-sm break-words text-text-muted">For {s.application.label}</p>}
                </div>
                <Button asChild>
                  <Link href={`/interview/${s.id}`} aria-label={`Continue: ${s.name}, started ${when(s)}`}>
                    Continue
                  </Link>
                </Button>
              </li>
            ))}
          </ul>
        </Exhibit>
      )}
      <Exhibit title="Start an interview" flush>
        <ul className="divide-y divide-border">
          {SCRIPTS.map((script) => (
            <li key={script.id} className="flex flex-col gap-3 px-4 py-4 sm:flex-row sm:items-center sm:justify-between lg:px-6">
              <div className="flex max-w-prose flex-col gap-1">
                <p className="font-semibold">{script.name}</p>
                <p className="text-sm">
                  {ABOUT[script.kind]} About {script.minutes} minutes.
                </p>
                <p className="text-xs text-text-muted">{script.provenance}</p>
              </div>
              <StartButton scriptId={script.id} applicationId={applicationId} label={script.kind === "case" ? "Start the case" : "Start the interview"} variant={open.length ? "secondary" : "primary"} />
            </li>
          ))}
        </ul>
      </Exhibit>
      <Exhibit title="Past interviews" flush={past.length > 0} source={past.length > 0 ? "the interviews you finished here" : undefined}>
        {past.length === 0 ? (
          <EmptyState title="No finished interviews yet">Your scores will appear here, with the number of areas each one is based on.</EmptyState>
        ) : (
          <ul className="divide-y divide-border">
            {past.map((s) => (
              <li key={s.id} className="flex flex-col gap-2 px-4 py-3 sm:flex-row sm:items-center sm:justify-between lg:px-6">
                <div className="min-w-0">
                  <Link href={`/interview/${s.id}`} className="inline-flex min-h-11 items-center font-semibold text-accent-strong hover:underline lg:min-h-0">
                    {s.name}
                  </Link>
                  <p className="text-sm text-text-muted">{when(s)}</p>
                  {s.application && <p className="text-sm break-words text-text-muted">For {s.application.label}</p>}
                </div>
                {s.feedback ? (
                  <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-sm">
                    <span>
                      <strong className="text-base tabular-nums">{s.feedback.overall.toFixed(1)}</strong> out of 5
                    </span>
                    <span className="text-text-muted">
                      from {s.feedback.areas} of {s.feedback.totalAreas} areas, {plural(s.answers, "answer")}
                    </span>
                    <EngineBadge engine={s.feedback.engine} model={s.feedback.model} />
                  </div>
                ) : (
                  <p className="text-sm text-text-muted">{s.answers ? "No score: you stopped before the scored part" : "No score, because no answer was given"}</p>
                )}
              </li>
            ))}
          </ul>
        )}
      </Exhibit>
    </>
  );
}
