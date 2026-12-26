import { desc, eq, getTableColumns } from "drizzle-orm";
import type { Metadata } from "next";
import Link from "next/link";
import { Button } from "@/components/ui/button";
import { EmptyState, Exhibit, PageHeader } from "@/components/ui/page";
import { careerFacts, db, documents } from "@/db";
import { requireUser } from "@/lib/auth/user";
import { FACT_KINDS, type FactKind } from "@/lib/profile/schemas";
import { plural } from "@/lib/utils";
import { AddFactButton, FactRow, SuggestionRow } from "./facts";

export const metadata: Metadata = { title: "Career facts" };

export default async function ProfilePage() {
  const user = await requireUser();
  const facts = await db()
    .select({ ...getTableColumns(careerFacts), fileName: documents.fileName })
    .from(careerFacts)
    .leftJoin(documents, eq(documents.id, careerFacts.sourceDocumentId))
    .where(eq(careerFacts.userId, user.id))
    .orderBy(desc(careerFacts.createdAt));
  const suggested = facts.filter((f) => f.status === "suggested");
  const confirmed = facts.filter((f) => f.status === "confirmed");
  const title = suggested.length
    ? `${plural(suggested.length, "fact")} from your CV ${suggested.length === 1 ? "needs" : "need"} your check`
    : confirmed.length
      ? `${plural(confirmed.length, "confirmed fact")} can support your CV`
      : "Add the facts your CV will stand on";

  return (
    <>
      <PageHeader
        title={title}
        lead="CVs and job checks may use only what you confirm here. Put every number you want to quote in the details."
        actions={<AddFactButton />}
      />
      {suggested.length > 0 && (
        <Exhibit title="Check these against your CV" source="text of the CV you uploaded, read by fixed rules" flush>
          <ul className="divide-y divide-border">
            {suggested.map((fact) => (
              <SuggestionRow key={fact.id} fact={fact} fileName={fact.fileName} />
            ))}
          </ul>
        </Exhibit>
      )}
      {confirmed.length === 0 ? (
        <Exhibit title="Confirmed facts">
          <EmptyState
            title={suggested.length ? "Nothing confirmed yet" : "No facts yet"}
            action={
              <Button asChild variant="secondary">
                <Link href="/cv">Upload a CV to get suggestions</Link>
              </Button>
            }
          >
            Add a role, a project or a skill yourself, or upload a CV and confirm what we find in it.
          </EmptyState>
        </Exhibit>
      ) : (
        (Object.keys(FACT_KINDS) as FactKind[]).map((kind) => {
          const ofKind = confirmed.filter((f) => f.kind === kind);
          return (
            ofKind.length > 0 && (
              <Exhibit key={kind} title={FACT_KINDS[kind].label} source="confirmed by you" flush>
                <ul className="divide-y divide-border">
                  {ofKind.map((fact) => (
                    <FactRow key={fact.id} fact={fact} />
                  ))}
                </ul>
              </Exhibit>
            )
          );
        })
      )}
    </>
  );
}
