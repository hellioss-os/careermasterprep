import type { Metadata } from "next";
import { Badge } from "@/components/ui/badge";
import { Exhibit, PageHeader } from "@/components/ui/page";
import { aiStatus } from "@/lib/ai";
import { requireUser } from "@/lib/auth/user";
import { storageConfigured } from "@/lib/storage";

export const metadata: Metadata = { title: "Connections" };

const AI = {
  ready: {
    label: "On",
    tone: "success",
    body: "Job analysis, CV wording and interview feedback can use Google Gemini. When you ask for one of them, the text it needs is sent to Google: the job post, your confirmed facts, or your interview answers. Nothing is sent until you press an AI button.",
  },
  key_only: { label: "Needs a model", tone: "warning", body: "A Gemini key is set, but no model has been chosen. The person who runs this site needs to set GEMINI_MODEL." },
  unconfigured: {
    label: "Not configured",
    tone: "neutral",
    body: "No AI is connected, so nothing in this app is written or scored by AI today. Job checks, CV truth checks, message suggestions and interview feedback run on fixed rules and are labelled that way.",
  },
} as const;

export default async function IntegrationsPage() {
  await requireUser();
  const ai = AI[aiStatus()];
  const storage = storageConfigured();
  const rows = [
    { name: "AI (Google Gemini)", ...ai },
    {
      name: "File storage",
      label: storage ? "On" : "Not configured",
      tone: storage ? ("success" as const) : ("neutral" as const),
      body: storage
        ? "Uploaded CVs are kept in private storage. They can only be downloaded through your account."
        : "Uploads and downloads are off until storage is set up. Everything else works.",
    },
    {
      name: "Gmail",
      label: "Not connected",
      tone: "neutral" as const,
      body: "Reading email is not available yet. Paste a recruiter message into an application, and we will suggest a stage from its wording for you to approve.",
    },
    {
      name: "LinkedIn, Indeed and Glassdoor",
      label: "By hand",
      tone: "neutral" as const,
      body: "These sites do not allow automated reading. Paste the job text and keep the link. This app never applies for you or signs in to them.",
    },
  ];
  return (
    <>
      <PageHeader title="Connections" lead="What this app is connected to, and what each part can see." />
      <Exhibit title="Status" source="this site's own configuration, checked as the page loaded" flush>
        <ul className="divide-y divide-border">
          {rows.map(({ name, label, tone, body }) => (
            <li key={name} className="flex flex-col gap-1 px-4 py-4 lg:px-6">
              <div className="flex flex-wrap items-center gap-2">
                <h3 className="font-semibold">{name}</h3>
                <Badge tone={tone}>{label}</Badge>
              </div>
              <p className="max-w-prose text-sm text-text-muted">{body}</p>
            </li>
          ))}
        </ul>
      </Exhibit>
    </>
  );
}
