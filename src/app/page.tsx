import Link from "next/link";
import { redirect } from "next/navigation";
import { Logo } from "@/components/logo";
import { Badge, SampleBadge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Exhibit } from "@/components/ui/page";
import { getUser } from "@/lib/auth/user";

const pipeline = [
  { stage: "Preparing", count: 3 },
  { stage: "Submitted", count: 5 },
  { stage: "Assessment", count: 2 },
  { stage: "Interview", count: 1 },
];

const parts = [
  { title: "Know where you stand", body: "Every application, its stage and its next deadline, with the full history of what changed and when." },
  { title: "Send a CV you can defend", body: "Each line links to a career fact you confirmed. If a claim or a number has no fact behind it, you cannot export it." },
  { title: "Practise the next interview", body: "Work through an original profitability case or a behavioural interview, then see feedback that quotes your own answers." },
];

export default async function LandingPage() {
  if (await getUser()) redirect("/dashboard");
  return (
    <div className="flex min-h-dvh flex-col">
      <header className="on-nav bg-nav text-white">
        <div className="mx-auto flex h-16 max-w-6xl items-center justify-between px-4 lg:px-10">
          <Logo />
          <Link href="/auth/sign-in" className="flex min-h-11 items-center px-2 text-sm font-semibold">
            Sign in
          </Link>
        </div>
      </header>
      <main className="mx-auto grid w-full max-w-6xl gap-10 px-4 py-10 lg:grid-cols-[1fr_1.1fr] lg:items-center lg:gap-16 lg:px-10 lg:py-20">
        <div className="flex flex-col items-start gap-6">
          <h1 className="font-title text-3xl font-semibold">Run your consulting applications like a well-managed project</h1>
          <p className="max-w-prose text-lg text-text-muted">
            MasterPrep keeps your jobs, CV versions, recruiter messages and interview practice together, so you always know what to do next.
          </p>
          <Button asChild>
            <Link href="/auth/sign-up">Create an account</Link>
          </Button>
        </div>
        <Exhibit title="Two assessments need an answer this week" source="made-up example data" actions={<SampleBadge />}>
          <ul className="flex flex-col gap-3 pt-2">
            {pipeline.map(({ stage, count }) => (
              <li key={stage} className="grid grid-cols-[6rem_1fr_1.5rem] items-center gap-3 text-sm">
                <span>{stage}</span>
                <span className="h-6 rounded-sm bg-accent" style={{ width: `${(count / 5) * 100}%` }} />
                <span className="text-right font-semibold tabular-nums">{count}</span>
              </li>
            ))}
          </ul>
          <div className="mt-5 flex flex-wrap items-center justify-between gap-2 border-t border-border pt-4 text-sm">
            <span>
              <strong>Finish the numerical test</strong> for Northgate Advisory
            </span>
            <Badge tone="warning">Due tomorrow</Badge>
          </div>
        </Exhibit>
      </main>
      <section className="border-t border-border bg-surface">
        <div className="mx-auto grid max-w-6xl gap-8 px-4 py-12 md:grid-cols-3 lg:px-10">
          {parts.map(({ title, body }) => (
            <div key={title} className="flex flex-col gap-2">
              <h2 className="text-lg font-semibold">{title}</h2>
              <p className="text-text-muted">{body}</p>
            </div>
          ))}
        </div>
      </section>
    </div>
  );
}
