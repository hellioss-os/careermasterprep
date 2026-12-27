import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Badge, EngineBadge, SampleBadge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Exhibit, Notice, PageHeader } from "@/components/ui/page";
import { AI_UNCONFIGURED, aiStatus } from "@/lib/ai";
import { requireUser } from "@/lib/auth/user";
import { formatDate, formatDateTime, relativeDay, todayIn } from "@/lib/dates";
import { fitBand } from "@/lib/domain/fit";
import { STAGE_TONES } from "@/lib/domain/stages";
import { stageLabel } from "@/lib/tracker/stages";
import { currentGates, jobName } from "@/lib/jobs/list";
import { hasInstructionText } from "@/lib/jobs/text";
import { countConfirmedFacts, getJobDetail, getOwnedJob } from "@/server/jobs/queries";
import { checkedLine, excerptFrom, postingAction, publishedOn, webLink } from "../discover/view";
import { SponsorshipEvidence } from "../evidence";
import { onlyExcerpt } from "../excerpt";
import { recordsOf } from "../posting";
import { PublishedOn } from "../published-on";
import { PrepareOne, TailorCv } from "../role-actions";
import { AddText } from "./add-text";
import { Eligibility, FitReport } from "./fit-report";
import { DismissedNotice, FitButtons, ManageJob, StartApplication } from "./job-actions";

export async function generateMetadata({ params }: PageProps<"/jobs/[id]">): Promise<Metadata> {
  const user = await requireUser();
  const job = await getOwnedJob(user.id, (await params).id);
  return { title: job ? jobName(job) : "Job" };
}

function headline(job: { title: string | null; company: string | null }, band: string | null, failed: string[], takenDown: boolean) {
  const named = job.title ?? job.company;
  const name = named ? jobName(job) : "This job";
  if (takenDown) return `${name} is no longer listed`;
  if (failed.includes("deadline")) return `${name} is closed`;
  if (failed.length) return `${name} is not open to you as stated`;
  if (!band) return name;
  return band === "Not enough information" ? `There is not enough to judge your fit for ${named ? name : "this job"}` : `${name} looks like a ${band.toLowerCase()} fit`;
}

export default async function JobPage({ params }: PageProps<"/jobs/[id]">) {
  const user = await requireUser();
  const [detail, factCount] = await Promise.all([getJobDetail(user.id, (await params).id), countConfirmedFacts(user.id)]);
  if (!detail) notFound();
  const { fit, outOfDate, application } = detail;
  const records = await recordsOf(detail.job.postingId);
  // The employer's own record speaks for the vacancy. The one the job was saved from says what its text is.
  const lead = records[0];
  const origin = records.find((r) => r.id === detail.job.postingId);
  const job = { ...detail.job, deadline: detail.job.deadline ?? lead?.deadline ?? null };
  const { timeZone } = user.profile;
  const today = todayIn(timeZone);
  const gates = fit ? currentGates(fit, job, today) : [];
  const failed = gates.flatMap((g) => (g.verdict === "fail" ? [g.key] : []));
  const name = jobName(job);
  const excerpt = origin && onlyExcerpt(job, origin) ? excerptFrom(origin) : null;
  const item = { kind: "job" as const, id: job.id, name, excerpt };
  const original = lead ? postingAction(lead) : null;
  const added = job.url ? webLink(job.url) : null;
  const ai = aiStatus();
  const aiReason =
    ai === "unconfigured" ? AI_UNCONFIGURED : ai === "key_only" ? "AI has a key but no model is chosen yet." : !job.description ? "There is no job text for AI to read." : !factCount ? "Confirm some career facts first." : null;

  const details: [string, React.ReactNode][] = [
    ["Company", job.company],
    ["Location", job.location],
    ["Type of job", job.employmentType],
    ["Salary", job.salary],
    ["Posted", job.postedOn && formatDate(job.postedOn)],
    ["Deadline", job.deadline && `${formatDate(job.deadline)}, ${relativeDay(job.deadline, today)}`],
  ];

  return (
    <>
      <PageHeader
        title={headline(job, fit && fitBand(fit.score, fit.coverage), failed, Boolean(lead?.closedAt))}
        actions={
          <>
            {application ? (
              <Button asChild>
                <Link href={`/applications/${application.id}`}>Open application</Link>
              </Button>
            ) : (
              <StartApplication id={job.id} company={job.company} title={job.title} />
            )}
            <TailorCv item={item} variant="secondary" />
            <PrepareOne item={item} variant="secondary" />
          </>
        }
      />
      {lead?.closedAt && (
        <Notice tone="warning" title={`${lead.via === "search" ? "Search no longer finds this vacancy, noticed on" : "The employer took this down on"} ${formatDate(todayIn(timeZone, lead.closedAt))}`}>
          It may no longer take applications. Check the original posting before you prepare anything.
        </Notice>
      )}
      {job.status === "dismissed" && <DismissedNotice id={job.id} />}
      <div className="grid items-start gap-6 lg:grid-cols-[minmax(0,1fr)_18rem]">
        <Exhibit title="Details" className="lg:order-2" actions={job.isSample ? <SampleBadge /> : undefined}>
          <dl className="grid grid-cols-[6.5rem_1fr] gap-x-3 gap-y-2 pt-1 text-sm">
            {details.map(([label, value]) => (
              <div key={label} className="contents">
                <dt className="text-text-muted">{label}</dt>
                <dd className="min-w-0 break-words">{value || <span className="text-text-muted">Not stated</span>}</dd>
              </div>
            ))}
            <dt className="text-text-muted">Added</dt>
            <dd>{formatDate(todayIn(timeZone, job.createdAt))}</dd>
            {application && (
              <>
                <dt className="text-text-muted">Application</dt>
                <dd>
                  <Badge tone={STAGE_TONES[application.stage]}>{stageLabel(application.stage)}</Badge>
                </dd>
              </>
            )}
          </dl>
          {lead && (
            <div className="mt-3 flex flex-col gap-1 border-t border-border pt-3 text-sm">
              <h3 className="font-semibold">Published on</h3>
              <PublishedOn places={publishedOn(lead, records.slice(1))} name={name}>
                <span className="block w-full">{checkedLine(lead, today, timeZone)}</span>
              </PublishedOn>
            </div>
          )}
          {(original ?? added) && (
            <a href={original?.href ?? added!} target="_blank" rel="noopener noreferrer" className="mt-2 flex min-h-11 items-center text-sm font-semibold text-accent-strong underline">
              {original?.label ?? "Open the original posting"}
            </a>
          )}
          <div className="mt-2 border-t border-border pt-2">
            <ManageJob id={job.id} name={name} status={job.status} hasApplication={Boolean(application)} />
          </div>
        </Exhibit>
        <div className="flex min-w-0 flex-col gap-6">
          {excerpt && <AddText id={job.id} from={excerpt} />}
          {fit && <Eligibility gates={gates} />}
          {job.sponsorship && (
            <Exhibit title="Sponsorship evidence" source="the vacancy and the official pages linked here, read by fixed rules" actions={<EngineBadge engine="rules" />}>
              <SponsorshipEvidence sponsorship={job.sponsorship} />
            </Exhibit>
          )}
          <FitReport
            fit={fit}
            gates={gates}
            outOfDate={outOfDate}
            factCount={factCount}
            checkedAt={fit ? formatDateTime(fit.createdAt, timeZone) : ""}
            buttons={<FitButtons id={job.id} checked={Boolean(fit)} aiReason={aiReason} />}
          />
          <Exhibit
            title={excerpt ? "Excerpt from the search index" : "Job text"}
            source={
              excerpt ? `a search index, read on ${formatDate(todayIn(timeZone, job.fetchedAt ?? job.createdAt))}` : job.source === "url" ? `read from the link on ${formatDate(todayIn(timeZone, job.fetchedAt ?? job.createdAt))}` : job.source === "text" ? `text you pasted on ${formatDate(todayIn(timeZone, job.fetchedAt ?? job.createdAt))}` : "entered by you"
            }
          >
            {hasInstructionText(job.description) && (
              <Notice tone="warning" className="mb-3">
                This text contains wording aimed at AI tools. It is shown as written and changes nothing in the checks.
              </Notice>
            )}
            {job.description ? <p className="max-w-prose pt-1 text-sm break-words whitespace-pre-wrap">{job.description}</p> : <p className="pt-1 text-sm text-text-muted">No text was saved. Edit the job to add it, so its requirements can be checked.</p>}
          </Exhibit>
        </div>
      </div>
    </>
  );
}
