import type { Metadata } from "next";
import { Badge } from "@/components/ui/badge";
import { Exhibit, Notice, PageHeader } from "@/components/ui/page";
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
  const status = aiStatus();
  const ai = AI[status];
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
      <GeminiSteps ready={status === "ready"} />
    </>
  );
}

const Out = ({ href, children }: { href: string; children: React.ReactNode }) => (
  <a href={href} target="_blank" rel="noopener noreferrer" className="flex min-h-11 items-center self-start font-semibold break-words text-accent-strong underline lg:min-h-0">
    {children}
  </a>
);
const Name = ({ children }: { children: string }) => <code className="rounded-sm bg-bg px-1 py-0.5 font-semibold whitespace-nowrap">{children}</code>;

const STEPS: { title: string; body: React.ReactNode }[] = [
  {
    title: "Create a key",
    body: (
      <>
        <p>Sign in to Google AI Studio and create an API key. Copy it straight into step 3 and nowhere else.</p>
        <Out href="https://aistudio.google.com/app/apikey">https://aistudio.google.com/app/apikey</Out>
      </>
    ),
  },
  {
    title: "Choose a model",
    body: (
      <>
        <p>Pick one that supports structured output, and copy its exact id from Google’s own list.</p>
        <Out href="https://ai.google.dev/gemini-api/docs/models">Google’s list of models</Out>
      </>
    ),
  },
  {
    title: "Add both to this site’s settings",
    body: (
      <>
        <p>
          For Production, add <Name>GEMINI_API_KEY</Name> with the key, marked as sensitive, and <Name>GEMINI_MODEL</Name> with the model id.
        </p>
        <Out href="https://vercel.com/hellioss/careermasterprep/settings/environment-variables">This site’s environment variables on Vercel</Out>
      </>
    ),
  },
  { title: "Redeploy", body: "On Vercel, open Deployments and redeploy the latest one. New settings do not reach a deployment that is already running." },
  {
    title: "See that it worked",
    body: "Reload this page. The first row under Status must say On. Then open one of your jobs and press “Ask AI”. The result names the model that answered.",
  },
];

function GeminiSteps({ ready }: { ready: boolean }) {
  return (
    <Exhibit title={ready ? "How Gemini was set up" : "Set up Gemini"} flush>
      <div className="flex flex-col gap-4 px-4 pt-1 pb-5 lg:px-6">
        <p className="max-w-prose text-sm text-text-muted">For the person who runs this site. It takes access to its Vercel project, and one key serves everyone who uses the site.</p>
        <Notice tone="warning" title="Never paste the key into a chat, an email or this app">
          Anyone who has it can use it at your cost. This app has no field for it and never shows it. If it was ever shared, delete it in Google AI Studio and create a new one.
        </Notice>
        <ol className="flex max-w-prose list-decimal flex-col gap-4 pl-5 text-sm marker:font-semibold">
          {STEPS.map(({ title, body }) => (
            <li key={title} className="pl-1">
              <h3 className="font-semibold">{title}</h3>
              <div className="flex flex-col">{body}</div>
            </li>
          ))}
        </ol>
      </div>
    </Exhibit>
  );
}
