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
    expect(facts.filter((f) => f.kind === "skill").map((f) => f.title)).toEqual(["Excel (pivot tables, VBA)", "SQL", "Power BI", "English (fluent)", "Indonesian"]);
    expect(facts).toHaveLength(9);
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

/** Invented. The structure of a dense student CV: employer above role, dates on their own line, wrapped lines. */
const dense = `RANI PRATIWI
Bandung | +62 811 0000 000 | rani@example.com
EDUCATION
UNIVERSITAS CONTOH, Faculty of Business
Bachelor of Economics (Marketing & Finance)
Aug 2022 - Jun 2027
● CGPA: 3.60/4.00
● Relevant Coursework - Statistics | Corporate Finance | Consumer Behaviour | Operations Management | Strategic
Management | Business Law | Market Research
KOLEJ SAMPEL, School of Management
Exchange Semester (Spring 2025)
Jan 2025 - May 2025
● Recipient of a travel grant
PROFESSIONAL EXPERIENCE
Lumbung Digital | Marketplace Unit
Data Analyst (Pricing) - Internship	Jan 2026 - Apr 2026
● Built weekly price reports for 35 sellers in a shared workbook and checked every change with the category team before
release, which cut corrections by 12%.
● Compared SKU-
level margins for 4 categories
Seller Operations - Internship	Aug 2025 - November 2025
● Answered questions from 60+ sellers and wrote the first guide that new members of the team still use for their daily and
weekly work.
Kopi Pelangi Raya (Coffee Chain)
Brand Activation - Contract
Feb 2024 – May 2024
● ● Ran tasting days in 6 outlets, with 900 visitors.
Mar 2023 – Jun 2023
Riset Kita Foundation
Field Assistant - Part Time
● Interviewed 24 shop owners.
ORGANIZATIONAL EXPERIENCE
Case Club - Universitas Contoh
Head of Training
Aug 2024 – Jul 2025
● Led 5 mentors through 8 practice sessions.
Student Council (BEM Contoh)
Staff of Public Relations
Sep 2022 – Aug 2023
● Wrote 20 posts.
HONOR & AWARDS
● [International] Finalist (2025): Example Venture Challenge by Example Business School
● [National] 1st Winner (2024): Business Case Competition by Universitas Percobaan (selected from 140 teams and
420 participants)
PROJECT
Coffee Market Entry | Valuation of a Retailer | Survey Dashboard
ACTIVITIES
Volunteer Experiences
Tutor at Example Learning House 2022 - 2023 | Judge for Example Student Pitch 2025
SKILLS AND CERTIFICATION
Tools: SQL, Excel (macros, charts), Tableau, R programming, Google Workspace, Looker Studio, Storefront Reports
Console, Notion.
Methods: Market Sizing, Survey and Interview Design, Price Tests
Certification: Data Analytics Certificate, Example Board (2024–2027) | Languages: Sundanese (Native), German (Basic)`;

describe("a dense student CV", () => {
  const found = factsFromText(dense);
  const of = (kind: string) => found.filter((f) => f.kind === kind);
  const row = (f: (typeof found)[number]) => [f.title, f.organization, f.startDate, f.endDate, f.detail ? f.detail.split("\n").length : 0];
  it("reads schools with their dates on a line of their own", () => {
    expect(of("education").map(row)).toEqual([
      ["Bachelor of Economics (Marketing & Finance)", "UNIVERSITAS CONTOH, Faculty of Business", "Aug 2022", "Jun 2027", 2],
      ["Exchange Semester (Spring 2025)", "KOLEJ SAMPEL, School of Management", "Jan 2025", "May 2025", 1],
    ]);
  });
  it("reads every job, two roles at one employer, and a date above the employer", () => {
    expect(of("experience").map(row)).toEqual([
      ["Data Analyst (Pricing) - Internship", "Lumbung Digital | Marketplace Unit", "Jan 2026", "Apr 2026", 2],
      ["Seller Operations - Internship", "Lumbung Digital | Marketplace Unit", "Aug 2025", "November 2025", 1],
      ["Brand Activation - Contract", "Kopi Pelangi Raya (Coffee Chain)", "Feb 2024", "May 2024", 1],
      ["Field Assistant - Part Time", "Riset Kita Foundation", "Mar 2023", "Jun 2023", 1],
    ]);
    expect(of("experience")[0]!.detail).toContain("with the category team before release, which cut corrections by 12%.");
    expect(of("experience")[0]!.detail).toContain("Compared SKU-level margins");
    expect(of("experience")[2]!.detail).toBe("Ran tasting days in 6 outlets, with 900 visitors.");
  });
  it("reads roles in clubs, and activities with their year", () => {
    expect(of("leadership").slice(0, 2).map(row)).toEqual([
      ["Head of Training", "Case Club - Universitas Contoh", "Aug 2024", "Jul 2025", 1],
      ["Staff of Public Relations", "Student Council (BEM Contoh)", "Sep 2022", "Aug 2023", 1],
    ]);
    expect(of("leadership").slice(2).map((f) => [f.title, f.startDate, f.endDate])).toEqual([
      ["Tutor at Example Learning House", "2022", "2023"],
      ["Judge for Example Student Pitch", "", "2025"],
    ]);
  });
  it("reads awards with a label and a year, also over two lines", () => {
    expect(of("award")).toMatchObject([
      { title: "[International] Finalist", organization: "Example Venture Challenge by Example Business School", endDate: "2025", detail: "" },
      { title: "[National] 1st Winner", organization: "Business Case Competition by Universitas Percobaan", endDate: "2024", detail: "(selected from 140 teams and 420 participants)" },
    ]);
    expect(of("project").map((f) => f.title)).toEqual(["Coffee Market Entry", "Valuation of a Retailer", "Survey Dashboard"]);
  });
  it("reads labelled skills, a certificate and languages", () => {
    expect(of("skill").map((f) => f.title)).toEqual([
      "SQL", "Excel (macros, charts)", "Tableau", "R programming", "Google Workspace", "Looker Studio", "Storefront Reports Console", "Notion",
      "Market Sizing", "Survey and Interview Design", "Price Tests", "Sundanese (Native)", "German (Basic)",
    ]);
    expect(of("certification")).toMatchObject([{ title: "Data Analytics Certificate", organization: "Example Board", startDate: "2024", endDate: "2027" }]);
  });
  it("quotes the text exactly", () => {
    for (const f of found) expect(dense).toContain(f.sourceQuote);
  });
});
