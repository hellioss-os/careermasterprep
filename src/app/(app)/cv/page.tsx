import type { Metadata } from "next";
import Link from "next/link";
import { Badge, SampleBadge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { EmptyState, Exhibit, Notice, PageHeader } from "@/components/ui/page";
import { requireUser } from "@/lib/auth/user";
import { fileSize, fileType, jobLabel } from "@/lib/cv/labels";
import { fitCv, printedLines } from "@/lib/cv/page";
import { blocks, checkTruth } from "@/lib/cv/truth";
import { formatDate, todayIn } from "@/lib/dates";
import { CV_TEMPLATE_LABELS } from "@/lib/domain/preparation";
import { storageConfigured } from "@/lib/storage";
import { plural } from "@/lib/utils";
import { listJobChoices, listVersions, toTruthJob } from "@/server/cv/queries";
import { listDocuments } from "@/server/documents/core";
import { listConfirmedFacts } from "@/server/facts/queries";
import { DeleteFile } from "./delete-file";
import { NewVersion } from "./new-version";
import { Uploader } from "./uploader";

export const metadata: Metadata = { title: "CV" };

function headline(ready: number, structured: number, versions: number, files: number, facts: number) {
  if (versions === 0) {
    if (facts > 0) return `You have ${plural(facts, "confirmed fact")} and no CV version yet`;
    return files > 0 ? "Find the career facts in your file, then build a CV from them" : "Upload your current CV to get started";
  }
  if (structured === 0) return versions === 1 ? "Your CV version is an uploaded file" : `Your ${versions} CV versions are uploaded files`;
  if (ready === structured) return structured === 1 ? "Your CV is ready to export" : structured === 2 ? "Both CV versions are ready to export" : `All ${structured} CV versions are ready to export`;
  if (ready === 0) return structured === 1 ? "Your CV needs work before you can export it" : `None of your ${structured} CV versions can be exported yet`;
  return `${ready} of ${structured} CV versions ${ready === 1 ? "is" : "are"} ready to export`;
}

export default async function CvPage({ searchParams }: { searchParams: Promise<{ job?: string | string[] }> }) {
  const user = await requireUser();
  const [{ job }, versions, files, facts, jobs] = await Promise.all([searchParams, listVersions(user.id), listDocuments(user.id), listConfirmedFacts(user.id), listJobChoices(user.id)]);
  const today = todayIn(user.profile.timeZone);
  const rows = versions.map((v) => {
    if (!v.content) return { ...v, state: "file" as const, problems: 0 };
    if (printedLines(v.content).length === 0) return { ...v, state: "empty" as const, problems: 0 };
    const truthJob = v.jobId ? toTruthJob({ title: v.jobTitle, company: v.jobCompany, description: v.jobDescription ?? "", requirements: v.jobRequirements }) : null;
    const problems = blocks(checkTruth({ content: v.content, facts, job: truthJob, today })).length;
    return { ...v, state: problems ? ("blocked" as const) : fitCv(v.content, v.template).over ? ("long" as const) : ("ready" as const), problems };
  });
  const preselected = typeof job === "string" ? jobs.find((j) => j.id === job) : undefined;

  const versionList = (
    <Exhibit title="CV versions" flush source={rows.length ? `${plural(rows.length, "version")} you made, checked against ${plural(facts.length, "confirmed fact")}` : undefined}>
      {rows.length === 0 ? (
        <div className="px-4 lg:px-6">
          <EmptyState title="No versions yet">
            {facts.length > 0 ? "Choose “New version” to turn your confirmed facts into a first draft." : "Upload a CV above and confirm the facts found in it, or start from a blank version."}
          </EmptyState>
        </div>
      ) : (
        <ul className="border-t border-border">
          {rows.map((v) => (
            <li key={v.id} className="border-b border-border last:border-b-0">
              <Link href={`/cv/${v.id}`} className="flex flex-col gap-1 px-4 py-3 hover:bg-bg sm:flex-row sm:items-center sm:justify-between sm:gap-4 lg:px-6">
                <span className="flex min-w-0 flex-col gap-0.5">
                  <span className="font-semibold break-words">{v.name}</span>
                  <span className="text-sm break-words text-text-muted">
                    {v.content && `${CV_TEMPLATE_LABELS[v.template]}. `}
                    {v.jobId ? `For ${jobLabel({ title: v.jobTitle, company: v.jobCompany })}` : "Not tied to a job"}
                    {v.usedBy.length > 0 && `. Used for ${v.usedBy.slice(0, 3).join(", ")}${v.usedBy.length > 3 ? ` and ${v.usedBy.length - 3} more` : ""}`}
                  </span>
                </span>
                <span className="flex shrink-0 flex-wrap items-center gap-2 text-sm text-text-muted">
                  {v.isSample && <SampleBadge />}
                  {v.state === "ready" && <Badge tone="success">Ready to export</Badge>}
                  {v.state === "blocked" && <Badge tone="danger">{v.problems} to fix</Badge>}
                  {v.state === "long" && <Badge tone="warning">Too long for its template</Badge>}
                  {v.state === "empty" && <Badge>Empty</Badge>}
                  {v.state === "file" && <Badge>{v.fileName ? "Uploaded file" : "File deleted"}</Badge>}
                  <span>Changed {formatDate(todayIn(user.profile.timeZone, v.updatedAt))}</span>
                </span>
              </Link>
            </li>
          ))}
        </ul>
      )}
    </Exhibit>
  );

  const uploaded = (
    <Exhibit title="Uploaded files" flush source={files.length ? "files you uploaded, or made here from one of them. Only you can open them" : undefined}>
      <div className="px-4 pt-1 pb-4 lg:px-6">
        {storageConfigured() ? <Uploader primary={files.length === 0 && rows.length === 0} /> : <Notice tone="warning">File storage is not configured, so files cannot be uploaded yet. You can still build a CV from your facts.</Notice>}
      </div>
      {files.length > 0 && (
        <ul className="border-t border-border">
          {files.map((f) => (
            <li key={f.id} className="flex flex-col gap-2 border-b border-border px-4 py-3 last:border-b-0 sm:flex-row sm:items-center sm:justify-between lg:px-6">
              <div className="min-w-0">
                <Link href={`/cv/documents/${f.id}`} className="inline-flex min-h-11 max-w-full items-center font-semibold hover:underline lg:min-h-0">
                  <span className="min-w-0 break-words">{f.fileName}</span>
                </Link>
                <p className="text-sm text-text-muted">
                  {[fileType(f.mimeType), fileSize(f.sizeBytes), f.pageCount && plural(f.pageCount, "page"), `added ${formatDate(todayIn(user.profile.timeZone, f.createdAt))}`].filter(Boolean).join(", ")}
                </p>
                {f.extractionError && <p className="text-sm text-warning">{f.extractionError}</p>}
              </div>
              <div className="flex shrink-0 gap-2">
                <Button asChild variant="secondary" size="sm">
                  <a href={`/api/documents/${f.id}`} download aria-label={`Download ${f.fileName}`}>
                    Download
                  </a>
                </Button>
                <DeleteFile id={f.id} name={f.fileName} usedBy={rows.filter((v) => v.documentId === f.id && !v.content).map((v) => v.name)} />
              </div>
            </li>
          ))}
        </ul>
      )}
    </Exhibit>
  );

  return (
    <>
      <PageHeader
        title={headline(rows.filter((r) => r.state === "ready").length, rows.filter((r) => r.state !== "file").length, rows.length, files.length, facts.length)}
        lead="Every line of a CV made here rests on a career fact you confirmed."
        actions={
          <NewVersion
            primary={facts.length > 0 || rows.length > 0}
            jobs={jobs.map((j) => ({ id: j.id, label: jobLabel(j) }))}
            versions={rows.map((v) => ({ id: v.id, name: v.name }))}
            files={files.map((f) => ({ id: f.id, name: f.fileName }))}
            factCount={facts.length}
            job={preselected ? { id: preselected.id, name: `${preselected.company ?? preselected.title ?? "Tailored"} CV` } : null}
          />
        }
      />
      {typeof job === "string" && !preselected && <Notice tone="warning">That job is no longer in your list, so it was not selected.</Notice>}

      {/* Uploading is the first step for someone new, so it leads until there is a version. */}
      {rows.length === 0 ? uploaded : versionList}
      {rows.length === 0 ? versionList : uploaded}
    </>
  );
}
