import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { z } from "zod";
import { Badge, SampleBadge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Exhibit, PageHeader } from "@/components/ui/page";
import { requireUser } from "@/lib/auth/user";
import { formatDate, formatDateTime, todayIn } from "@/lib/dates";
import { isClosed, STAGE_TONES } from "@/lib/domain/stages";
import { PREPARATION_LABELS } from "@/lib/domain/preparation";
import { isSent, stageLabel } from "@/lib/tracker/stages";
import { preparationOf } from "@/server/preparation/queries";
import { applicationTitle } from "@/lib/tracker/list";
import { openDeadline } from "@/lib/tracker/next";
import { getApplication, listCvChoices, listHistory, listPractice } from "@/server/applications/queries";
import { listMessages } from "@/server/messages/queries";
import { DueBadge } from "../due-badge";
import { CvPicker } from "./cv-picker";
import { DeleteApplication } from "./delete-application";
import { History } from "./history";
import { Messages } from "./messages";
import { NextAction } from "./next-action";
import { StageControl } from "./stage-control";

export const metadata: Metadata = { title: "Application" };

const link = "font-semibold text-accent-strong underline";

export default async function ApplicationPage({ params }: { params: Promise<{ id: string }> }) {
  const user = await requireUser();
  const { id } = await params;
  if (!z.uuid().safeParse(id).success) notFound();
  const [found, history, messages, cvChoices, practice, preparation] = await Promise.all([
    getApplication(user.id, id),
    listHistory(user.id, id),
    listMessages(user.id, id),
    listCvChoices(user.id),
    listPractice(user.id, id),
    preparationOf(user.id, id),
  ]);
  if (!found) notFound();
  const { application: a, job, cv } = found;
  const { timeZone } = user.profile;
  const today = todayIn(timeZone);
  const deadline = openDeadline(a);

  return (
    <div className="flex flex-col gap-6 wrap-anywhere">
      <PageHeader
        title={applicationTitle(a, today)}
        lead={
          <div className="flex flex-wrap items-center gap-2">
            <span>{[a.roleTitle, a.company, a.location].filter(Boolean).join(", ")}</span>
            {a.isSample && <SampleBadge />}
          </div>
        }
        actions={
          <>
            <Button variant="secondary" asChild>
              <Link href={`/interview?application=${id}`}>Practise for this role</Link>
            </Button>
            <Button variant="secondary" asChild>
              <Link href={`/applications/${id}/edit`}>Edit</Link>
            </Button>
          </>
        }
      />
      <div className="grid gap-6 lg:grid-cols-[minmax(0,1.7fr)_minmax(0,1fr)] lg:grid-rows-[auto_1fr]">
        <div className="flex min-w-0 flex-col gap-6">
          <Exhibit title="Stage" actions={<Badge tone={STAGE_TONES[a.stage]}>{stageLabel(a.stage)}</Badge>}>
            <p className="pb-4 text-sm text-text-muted">Recorded {formatDateTime(a.stageChangedAt, timeZone)}</p>
            <StageControl key={a.stage} id={id} stage={a.stage} today={today} />
          </Exhibit>
          {!isClosed(a.stage) && (
            <Exhibit title="Next action">
              <NextAction key={`${a.nextAction}|${a.nextActionDue}`} id={id} nextAction={a.nextAction} nextActionDue={a.nextActionDue}>
                <div className="flex flex-wrap items-center gap-2">
                  <p>{a.nextAction}</p>
                  {a.nextActionDue ? <DueBadge day={a.nextActionDue} today={today} /> : <span className="text-sm text-text-muted">No date set</span>}
                </div>
              </NextAction>
            </Exhibit>
          )}
        </div>
        <div className="flex min-w-0 flex-col gap-6 lg:col-start-2 lg:row-span-2 lg:row-start-1">
          <Exhibit title="Details">
            <dl className="flex flex-col gap-3 text-sm">
              <Detail label="Application deadline">
                {a.deadline ? (
                  <span className="flex flex-wrap items-center gap-2">
                    {formatDate(a.deadline)}
                    {deadline && <DueBadge day={deadline} today={today} />}
                  </span>
                ) : (
                  "Not stated"
                )}
              </Detail>
              <Detail label="Submitted">{!isSent(a.stage) ? "Not sent yet" : a.submittedOn ? formatDate(a.submittedOn) : "Date not recorded"}</Detail>
              {preparation && (
                <Detail label="Documents">
                  <Link href={`/prepare/${preparation.batchId}#p-${preparation.id}`} className={link}>
                    {PREPARATION_LABELS[preparation.status]}
                  </Link>
                </Detail>
              )}
              <Detail label="Location">{a.location || "Not stated"}</Detail>
              <Detail label="Job post">
                {job ? (
                  <Link href={`/jobs/${job.id}`} className={link}>
                    {job.title ?? "Untitled job"}
                  </Link>
                ) : (
                  "No job linked"
                )}
              </Detail>
            </dl>
          </Exhibit>
          <Exhibit title="CV">
            <div className="flex flex-col gap-3 text-sm">
              {cvChoices.length > 0 ? (
                <CvPicker key={a.cvVersionId ?? ""} id={id} current={a.cvVersionId} choices={cvChoices} />
              ) : (
                <p className="text-text-muted">You have no CV yet. Add one, then link the version you send here.</p>
              )}
              <div className="flex flex-wrap gap-x-4">
                {cv && (
                  <Link href={`/cv/${cv.id}`} className={`${link} flex min-h-11 items-center lg:min-h-8`}>
                    Open the linked CV
                  </Link>
                )}
                <Link href={job ? `/cv?job=${job.id}` : "/cv"} className={`${link} flex min-h-11 items-center lg:min-h-8`}>
                  {job ? "Tailor a CV for this job" : cvChoices.length > 0 ? "See all CVs" : "Add a CV"}
                </Link>
              </div>
            </div>
          </Exhibit>
          <Exhibit title="Practice for this role" source={practice.length ? "interviews you started for this application" : undefined}>
            <div className="flex flex-col text-sm">
              {practice.length === 0 && <p className="text-text-muted">No interview practised for this application yet.</p>}
              {practice.map((p) => (
                <Link key={p.id} href={`/interview/${p.id}`} className={`${link} flex min-h-11 items-center lg:min-h-8`}>
                  {p.kind === "case" ? "Case interview" : "Behavioural interview"}, {formatDate(todayIn(timeZone, p.createdAt))}
                  {p.status === "active" && ", not finished"}
                </Link>
              ))}
              <div className="flex flex-wrap gap-x-4">
                <Link href={`/interview?application=${id}`} className={`${link} flex min-h-11 items-center lg:min-h-8`}>
                  Practise an interview
                </Link>
                {a.stage === "assessment" && (
                  <Link href="/assessments" className={`${link} flex min-h-11 items-center lg:min-h-8`}>
                    Practise a test
                  </Link>
                )}
              </div>
            </div>
          </Exhibit>
          <Exhibit title="Notes">
            <p className={a.notes ? "text-sm whitespace-pre-wrap" : "text-sm text-text-muted"}>{a.notes || "No notes yet. Choose Edit to add contacts, questions or reasons to apply."}</p>
          </Exhibit>
        </div>
        <div className="flex min-w-0 flex-col gap-6">
          <Messages applicationId={id} stage={a.stage} messages={messages} today={today} />
          <History events={history} messageIds={new Set(messages.map((m) => m.id))} timeZone={timeZone} />
          <DeleteApplication id={id} historyCount={history.length} messageCount={messages.length} hasJob={job !== null} />
        </div>
      </div>
    </div>
  );
}

function Detail({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div className="flex flex-col gap-0.5">
      <dt className="text-xs text-text-muted">{label}</dt>
      <dd>{children}</dd>
    </div>
  );
}
