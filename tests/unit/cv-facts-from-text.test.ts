import { describe, expect, it } from "vitest";
import { factsFromText } from "@/lib/cv/facts-from-text";

const english = `Ayu Lestari
Jakarta | ayu@example.com

Summary
Curious student who worked from 2020 – 2021 on many things.

EDUCATION
Universitas Contoh\tJakarta
Bachelor of Management\tAug 2023 – Expected Aug 2027
• GPA 3.75 of 4.00

Work Experience
PT Maju Jaya\tJakarta
Business Analyst Intern\tJun 2025 – Aug 2025
• Supported a pricing review of 40 stores and wrote the summary that
the team used in its final report
• Cut reporting time by 25%
Contoh Consulting Club\tDepok
Project Coordinator\tJan 2024 – Present
• Planned 3 client projects

Awards & Honors
1st Place, National Case Competition\t2025
Something with no date

Skills
Tools: Excel (pivot tables, VBA), SQL, Power BI
Languages: English (fluent), Indonesian
I am a very hard working person who loves teamwork.

References
Available 2020 – 2021`;

const indonesian = `PENDIDIKAN
Sarjana Manajemen – Universitas Contoh (Agustus 2023 – sekarang)

PENGALAMAN ORGANISASI
Ketua Divisi Acara | Himpunan Mahasiswa Manajemen | Januari 2024 – Desember 2024
- Memimpin 12 anggota

KEAHLIAN
Excel, Analisis data`;

describe("facts from a CV", () => {
  const facts = factsFromText(english);
  it("reads entries with the employer above the role", () => {
    expect(facts.filter((f) => f.kind === "experience")).toMatchObject([
      {
        title: "Business Analyst Intern",
        organization: "PT Maju Jaya",
        startDate: "Jun 2025",
        endDate: "Aug 2025",
        detail: "Supported a pricing review of 40 stores and wrote the summary that the team used in its final report\nCut reporting time by 25%",
      },
      { title: "Project Coordinator", organization: "Contoh Consulting Club", startDate: "Jan 2024", endDate: "Present" },
    ]);
    expect(facts.find((f) => f.kind === "education")).toMatchObject({ title: "Bachelor of Management", organization: "Universitas Contoh", endDate: "Expected Aug 2027" });
  });
  it("reads dated awards and plain skills, and leaves the rest out", () => {
    expect(facts.filter((f) => f.kind === "award")).toMatchObject([{ title: "1st Place, National Case Competition", endDate: "2025" }]);
    expect(facts.filter((f) => f.kind === "skill").map((f) => f.title)).toEqual(["Excel (pivot tables, VBA)", "SQL", "Power BI"]);
    expect(facts).toHaveLength(7);
  });
  it("quotes the text exactly", () => {
    for (const f of [...facts, ...factsFromText(indonesian)]) expect((english + indonesian).includes(f.sourceQuote) && f.sourceQuote.length > 0).toBe(true);
  });
  it("reads Indonesian headings, months and one-line entries", () => {
    expect(factsFromText(indonesian)).toMatchObject([
      { kind: "education", title: "Sarjana Manajemen", organization: "Universitas Contoh", startDate: "Agustus 2023", endDate: "sekarang" },
      { kind: "leadership", title: "Ketua Divisi Acara", organization: "Himpunan Mahasiswa Manajemen", startDate: "Januari 2024", endDate: "Desember 2024", detail: "Memimpin 12 anggota" },
      { kind: "skill", title: "Excel" },
      { kind: "skill", title: "Analisis data" },
    ]);
  });
  it.each([
    ["role, then employer, then dates on their own line", "Experience\nBusiness Analyst Intern\nPT Maju Jaya\nJun 2025 - Aug 2025\n• Did work"],
    ["role with dates, then employer", "Experience\nBusiness Analyst Intern   Jun 2025 - Aug 2025\nPT Maju Jaya\n• Did work"],
    ["employer with dates, then role", "Experience\nPT Maju Jaya\tJun 2025 - Aug 2025\nBusiness Analyst Intern\n• Did work"],
    ["one line with a comma", "Experience\nBusiness Analyst Intern, PT Maju Jaya (Jun 2025 - Aug 2025)\n• Did work"],
  ])("reads %s", (_, text) => {
    expect(factsFromText(text)).toMatchObject([{ title: "Business Analyst Intern", organization: "PT Maju Jaya", startDate: "Jun 2025", endDate: "Aug 2025", detail: "Did work" }]);
  });
  it("skips what it cannot tell apart", () => {
    expect(factsFromText("Experience\nNorthgate\tJun 2025 - Aug 2025\nSouthgate\n• Did work")).toEqual([]);
    expect(factsFromText("Experience\nWorked in many places between Jun 2025 - Aug 2025 and learned a lot")).toEqual([]);
    expect(factsFromText("No headings here, Analyst at PT Maju Jaya, Jun 2025 - Aug 2025")).toEqual([]);
    expect(factsFromText("")).toEqual([]);
  });
  it("suggests the same fact once", () => expect(factsFromText("Skills\nExcel, SQL\nTools\nexcel")).toHaveLength(2));
});
