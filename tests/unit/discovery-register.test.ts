import { describe, expect, it } from "vitest";
import { nextRefreshAt } from "@/lib/discovery/page";
import { csvFields, findRegisterFile, parseRegister } from "@/lib/discovery/register";
import { withWrittenLanguage, writtenIn } from "@/lib/discovery/written-language";

const filler = Array.from({ length: 1000 }, (_, i) => `Filler ${i} Ltd,Leeds,,Worker (A rating),Skilled Worker`);
const file = (rows: string[], header = "Organisation Name,Town/City,County,Type & Rating,Route") => ["\uFEFF" + header, ...rows, ...filler].join("\r\n");

describe("the register of licensed sponsors", () => {
  it("reads quoted fields", () => expect(csvFields('"A, ""B"" Ltd", London ,,x')).toEqual(['A, "B" Ltd', "London", "", "x"]));
  it("finds only the exact organisation", () => {
    const csv = file([
      "Example Payments UK Ltd,London,,Worker (A rating),Skilled Worker",
      "Example Consulting Limited,Horley,,Worker (A rating),Skilled Worker",
      '"EXAMPLE PAYMENTS, UK LTD.",Bristol,,Worker (A (SME+)),Skilled Worker',
    ]);
    expect(parseRegister(csv, ["Example Payments UK Ltd"])!.map((e) => e.town)).toEqual(["London", "Bristol"]);
    expect(parseRegister(csv, ["Example"])).toEqual([]);
    expect(parseRegister(csv, ["Example Payments Ltd"])).toEqual([]);
  });
  it("counts only the Skilled Worker route with an A rating", () => {
    const csv = file(["Example Ltd,London,,Worker (B rating),Skilled Worker", "Example Ltd,London,,Worker (A rating),Global Business Mobility: Senior or Specialist Worker", "Example Ltd,London,,Temporary Worker (A rating),Creative Worker"]);
    expect(parseRegister(csv, ["Example Ltd"])).toEqual([]);
  });
  it("gives nothing when the file is not the one it knows", () => {
    expect(parseRegister(file([], "Name,Town"), ["Example Ltd"])).toBeNull();
    expect(parseRegister("<html>", ["Example Ltd"])).toBeNull();
  });
  it("finds the file of the day and its date", () => {
    const url = "https://assets.publishing.service.gov.uk/media/abc/SP_-_Worker_and_Temporary_Worker_Web_Register_-_2026-12-24.csv";
    expect(findRegisterFile(`<a href="${url}">CSV</a>`)).toEqual({ url, date: "2026-12-24" });
    expect(findRegisterFile("<a href='https://elsewhere.test/worker.csv'>")).toBeNull();
  });
});

describe("the language a vacancy is written in", () => {
  const german = "Wir suchen eine Person für unser Team in Berlin und du hast Freude an der Arbeit mit Daten. ".repeat(6);
  const english = "You will work with the team in Berlin and support our clients with analysis for their projects. ".repeat(6);
  const none = { skills: [], languages: [], degree: null, graduation: null, minYears: null, workAuthorization: null, sponsorship: null };
  it("names it only for enough text", () => {
    expect([writtenIn(german), writtenIn(english), writtenIn("Wir suchen dich")]).toEqual(["German", "English", null]);
  });
  it("counts as a language the vacancy asks for, with its own words", () => {
    const [language] = withWrittenLanguage(none, german).languages;
    expect(language).toMatchObject({ language: "German", text: "Written in German" });
    expect(german).toContain(language!.quote);
    expect(withWrittenLanguage(none, english)).toEqual(none);
  });
});

describe("when new roles may be checked again", () => {
  const now = new Date("2026-12-26T10:00:00Z");
  it("is ten minutes after the last check", () => {
    expect(nextRefreshAt(null, now)).toBeNull();
    expect(nextRefreshAt(new Date("2026-12-26T09:50:00Z"), now)).toBeNull();
    expect(nextRefreshAt(new Date("2026-12-26T09:55:00Z"), now)).toEqual(new Date("2026-12-26T10:05:00Z"));
  });
});
