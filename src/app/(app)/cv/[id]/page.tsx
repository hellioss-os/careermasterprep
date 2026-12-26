import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { cache } from "react";
import { SampleBadge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Exhibit, Notice, PageHeader } from "@/components/ui/page";
import { AI_UNCONFIGURED, aiStatus } from "@/lib/ai";
import { requireUser } from "@/lib/auth/user";
import { fileSize, fileType, jobLabel } from "@/lib/cv/labels";
import { contentFromFacts } from "@/lib/cv/content";
import { todayIn } from "@/lib/dates";
import { plural } from "@/lib/utils";
import { listRevisions } from "@/server/cv/core";
import { applicationsUsing, getOwnedVersion, listJobChoices, toFactInput, truthJob } from "@/server/cv/queries";
import { getOwnedDocument } from "@/server/documents/core";
import { isId } from "@/server/documents/http";
import { listConfirmedFacts } from "@/server/facts/queries";
import { Editor, UsedBy } from "./editor";
import { VersionActions } from "./version-actions";

const load = cache(async (userId: string, id: string) => (isId(id) ? getOwnedVersion(userId, id) : null));

export async function generateMetadata({ params }: { params: Promise<{ id: string }> }): Promise<Metadata> {
  const user = await requireUser();
  return { title: (await load(user.id, (await params).id))?.name ?? "CV version" };
}

export default async function CvVersionPage({ params }: { params: Promise<{ id: string }> }) {
  const user = await requireUser();
  const version = await load(user.id, (await params).id);
  if (!version) notFound();

  if (!version.content) {
    const [file, uses] = await Promise.all([version.documentId ? getOwnedDocument(user.id, version.documentId) : null, applicationsUsing(user.id, version.id)]);
    return (
      <>
        <PageHeader
          title={file ? "This version is a file you uploaded" : "The file behind this version was deleted"}
          lead={
            <span className="flex flex-wrap items-center gap-2 break-words">
              {version.name} {version.isSample && <SampleBadge />}
            </span>
          }
          actions={<VersionActions id={version.id} name={version.name} jobId={version.jobId} dirty={false} usedBy={uses.map((u) => u.company)} />}
        />
        <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_19rem] lg:items-start">
          <Exhibit title="File">
            {file ? (
              <div className="flex flex-col gap-3">
                <p className="break-words">
                  <strong>{file.fileName}</strong>
                  <span className="block text-sm text-text-muted">{[fileType(file.mimeType), fileSize(file.sizeBytes), file.pageCount && plural(file.pageCount, "page")].filter(Boolean).join(", ")}</span>
                </p>
                <p className="text-sm text-text-muted">The truth check does not cover an uploaded file. To have every line checked, make a new version from your confirmed facts.</p>
                <div className="flex flex-wrap gap-2">
                  <Button asChild>
                    <a href={`/api/documents/${file.id}`} download>
                      Download
                    </a>
                  </Button>
                  <Button asChild variant="secondary">
                    <Link href={`/cv/documents/${file.id}`}>Open the file&apos;s page</Link>
                  </Button>
                </div>
              </div>
            ) : (
              <Notice tone="warning">Only the name and its applications are left. Delete this version if you no longer need them.</Notice>
            )}
          </Exhibit>
          <UsedBy uses={uses} />
        </div>
      </>
    );
  }

  const [facts, jobs, job, uses, revisions, parent] = await Promise.all([
    listConfirmedFacts(user.id),
    listJobChoices(user.id),
    truthJob(user.id, version.jobId),
    applicationsUsing(user.id, version.id),
    listRevisions(user.id, version.id),
    version.parentId ? getOwnedVersion(user.id, version.parentId) : null,
  ]);
  // A dismissed job is no longer offered, but stays selected on the version that was made for it.
  const choices = version.jobId && job && !jobs.some((j) => j.id === version.jobId) ? [{ id: version.jobId, title: job.title, company: job.company }, ...jobs] : jobs;
  const ai = aiStatus();
  const today = todayIn(user.profile.timeZone);
  const origin = parent?.content
    ? { label: `“${parent.name}”`, content: parent.content }
    : facts.length
      ? { label: "all your confirmed facts", content: contentFromFacts({ fullName: "", contactLine: "" }, facts, today) }
      : null;
  return (
    <Editor
      key={version.id}
      version={{ id: version.id, name: version.name, jobId: version.jobId, content: version.content, template: version.template, updatedAt: version.updatedAt.toISOString(), isSample: version.isSample }}
      facts={facts.map(toFactInput)}
      jobs={choices.map((j) => ({ id: j.id, label: jobLabel(j) }))}
      job={job}
      uses={uses}
      today={today}
      timeZone={user.profile.timeZone}
      revisions={revisions.map((r) => ({ ...r, createdAt: r.createdAt.toISOString() }))}
      origin={origin}
      aiUnavailable={ai === "ready" ? null : ai === "key_only" ? "AI has a key but no model has been chosen yet. Everything else on this page works without it." : AI_UNCONFIGURED}
    />
  );
}
