export type Option = {
  id: string;
  text: string;
  /** The number the text stands for, so a test can check it. */
  value?: number;
};
export type DataTable = { title: string; columns: string[]; rows: { label: string; values: number[] }[] };
export type Question = {
  id: string;
  /** What the question is about: a passage or a table, shared by several questions. */
  passage?: string;
  table?: string;
  prompt: string;
  options: Option[];
  answer: string;
  explanation: string;
  /** Suggested time. */
  seconds: number;
};
export type AssessmentSet = {
  id: string;
  name: string;
  description: string;
  tables: Record<string, DataTable>;
  questions: Question[];
};

/** What the browser gets while an attempt is open: no answer and no explanation. */
export type OpenQuestion = Pick<Question, "id" | "passage" | "prompt" | "seconds"> & { table?: DataTable; options: Pick<Option, "id" | "text">[] };
export type ReviewedQuestion = OpenQuestion & { answer: string; explanation: string; chosen: string | null };
