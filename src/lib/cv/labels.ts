import type { FactInput } from "@/lib/ai/types";

export const jobLabel = (job: { title: string | null; company: string | null }) => `${job.title ?? "Role not stated"} at ${job.company ?? "company not stated"}`;
export const factLabel = (f: Pick<FactInput, "title" | "organization">) => (f.organization ? `${f.title}, ${f.organization}` : f.title);
export const KIND_LABELS: Record<FactInput["kind"], string> = {
  experience: "Experience",
  education: "Education",
  project: "Project",
  leadership: "Leadership",
  skill: "Skill",
  award: "Award",
  certification: "Certification",
};
export const fileSize = (bytes: number) => (bytes < 1024 * 1024 ? `${Math.max(1, Math.round(bytes / 1024))} KB` : `${(bytes / 1024 / 1024).toFixed(1)} MB`);
export const fileType = (mime: string) => (mime === "application/pdf" ? "PDF" : "DOCX");
