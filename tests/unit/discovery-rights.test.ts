import { describe, expect, it } from "vitest";
import { rankPosting, type Seeker } from "@/lib/discovery/rank";
import { readSponsorship, rightsRule, UNREAD, withRegister } from "@/lib/discovery/sponsorship";
import { textLanguage } from "@/lib/discovery/written-language";
import { findRequirements, toStored } from "@/lib/jobs/requirements";
import { readRights } from "@/lib/discovery/rights";

const read = (text: string, countries = ["GB"]) =>
  readSponsorship(`About the role\nYou will work with clients.\n${text}`, { sourceName: "Test Board", url: "https://example.com/1", postedOn: "2026-12-01", checkedOn: "2026-12-26", countries });
const register = (s: ReturnType<typeof read>) => withRegister(s, { name: "Example Ltd", town: "London", rating: "Worker (A rating)" }, { url: "https://www.gov.uk/x", date: "2026-12-24" }, "2026-12-26", ["GB"]);

describe("refusals in other languages", () => {
  it.each([
    ["Internationale sollicitanten zijn welkom, maar wij kunnen geen werkvergunningen sponsoren.", "NL"],
    ["Vi välkomnar internationella ansökningar, men vi kan tyvärr inte erbjuda sponsring för arbetstillstånd, så du behöver ha full rätt att bo och arbeta i Sverige.", "SE"],
    ["Leider können wir kein Visa-Sponsoring anbieten.", "DE"],
    ["Wir können für diese Stelle keine Visa sponsern.", "DE"],
    ["Nous ne pouvons pas sponsoriser de visa pour ce poste.", "FR"],
  ])("%s", (text, country) => {
    const result = read(text, [country]);
    expect(result.status).toBe("none");
    expect(text).toContain(result.evidence[0]!.excerpt);
  });
  it("shows a nationality rule beside a refusal", () => {
    const result = read("Wij kunnen geen werkvergunningen sponsoren; je moet de Nederlandse nationaliteit bezitten en gerechtigd zijn om in Nederland te werken.", ["NL"]);
    expect(result.status).toBe("none");
    expect(rightsRule(result)).toBe("citizens");
  });
});

describe("work rights as real vacancies word them", () => {
  it.each([
    ["Bewerbende müssen eine Arbeitserlaubnis haben, die es ihnen ermöglicht, in der EU zu reisen und zu arbeiten", "DE", "right_to_work"],
    ["Die Bewerber:innen müssen eine Arbeitserlaubnis haben, die es Ihnen ermöglicht, in der EU zu reisen und zu arbeiten", "DE", "right_to_work"],
    ["Aktuelle Passinhaber:innen, Staatsbürgerschaft und/oder Arbeitserlaubnis für Deutschland.", "DE", "right_to_work"],
    ["Aktuelle Staatsbürgerschaft, Passinhaber:in und/oder Arbeitserlaubnis für die Schweiz.", "CH", "right_to_work"],
    ["Arbeitserlaubnis, die Reisen und Arbeit innerhalb der EU ermöglicht.", "DE", "right_to_work"],
    ["Arbeitserlaubnis: Gültige Arbeitserlaubnis für Deutschland.", "DE", "right_to_work"],
    ["Aktuelle Passinhaber:innen und Staatsbürgerschaft der Bundesrepublik Deutschland.", "DE", "citizens"],
    ["Nederlandse nationaliteit vereist, vanwege veiligheidsscreenings", "NL", "citizens"],
    ["Du måste vara svensk medborgare.", "SE", "citizens"],
    ["Vous devez être titulaire d'un permis de travail en cours de validité.", "FR", "right_to_work"],
    ["Nationalité française obligatoire.", "FR", "citizens"],
    ["You are an Australian citizen or possess Australian residency", "AU", "citizens_or_pr"],
    ["Must be currently based in Singapore with eligible work rights", "SG", "right_to_work"],
    ["UAE student visa or dependent visa required", "AE", "right_to_work"],
    ["You must have full right to live and work in Sweden.", "SE", "right_to_work"],
    ["UAE National (Emirati)", "AE", "citizens"],
    ["UAE passport & Family book holder", "AE", "citizens"],
    ["Be a British National", "GB", "citizens"],
    ["Must hold, or be eligible to obtain, UK Ministry of Defence Security Clearance (SC or higher); UK passport required.", "GB", "citizens"],
    ["We ask that you only apply if you meet the residency requirements (i.e. you are a British citizen or have been resident in the UK for the past 5 years), as this is the prerequisite for a security clearance.", "GB", "clearance"],
    ["Due to the nature of the work undertaken successful applicants will need to have active UK SC Clearance or the ability to gain UK SC clearance.", "GB", "clearance"],
    ["Candidates will be required to hold, or be eligible to obtain, Security Clearance (SC).", "GB", "clearance"],
    ["We are recruiting for PMO specialists, and are seeking candidates that currently hold highest UK government clearance.", "GB", "clearance"],
    ["Applicants must have at least 5 years of continuous residency in the UK.", "GB", "clearance"],
  ])("%s", (text, country, rule) => {
    const result = read(text, [country]);
    expect(result.status).toBe("authorization_required");
    expect(rightsRule(result)).toBe(rule);
    expect(text).toContain(result.evidence[0]!.excerpt);
    expect(register(result).status).toBe("authorization_required");
  });
});

describe("lines the rules cannot settle", () => {
  it.each([
    ["Security clearance or the ability to obtain a clearance.", "SG"],
    ["Eligible and willing to obtain UK Security Clearance where required.", "GB"],
    ["Because of our Government clients, you may need to be eligible for UK Security Clearance (SC).", "GB"],
    ["Minimum of 3 years of residency in Italy with a strong understanding of its culture.", "GB"],
    ["Fluency in Dutch is a mandatory requirement, as is residency in the Netherlands.", "NL"],
    ["Bei Fragen zum Visum melde dich gern bei uns.", "DE"],
    ["Mer om medborgarskap finns på vår sida.", "SE"],
    ["Your visa status will be discussed in the interview.", "GB"],
  ])("%s", (text, country) => {
    const result = read(text, [country]);
    expect(result.status).toBe("unknown");
    expect(result.evidence[0]).toMatchObject({ claim: UNREAD });
    expect(text).toContain(result.evidence[0]!.excerpt);
  });
  it("shows a wish as a wish", () => {
    const result = read("Security clearance or the ability to obtain a clearance preferred.");
    expect(result.status).toBe("unknown");
    expect(result.evidence[0]!.claim).toMatch(/wish/);
  });
  it("keeps the register away from clearance, passports, nationality and residency", () => {
    for (const text of ["Eligible to obtain UK Security Clearance where required.", "You may need a UK passport.", "Nationality may matter for some projects.", "Minimum of 3 years of residency in Italy."]) expect(register(read(text)).status, text).toBe("unknown");
    expect(register(read("Please state whether you need visa sponsorship.")).status).toBe("possible");
  });
  it.each([
    "We hire without regard to race, national origin, nationality or citizenship.",
    "We will never ask for your passport or bank details during the interview process.",
    "Work perks: visa card provided upon joining",
    "You will help our clients better serve citizens throughout the UK.",
    "A team of over 65 nationalities.",
    "Weder bei der Einstellung noch danach werden Entscheidungen auf Basis von Hautfarbe, Nationalität oder Alter getroffen.",
    "Le groupe s'engage à promouvoir tous les talents, quels que soient leur origine, nationalité ou âge.",
    "Ongeacht geslacht, afkomst of nationaliteit.",
    "Prepare customs clearance documents and venue permits.",
    "All UAE national holidays are paid.",
    "Work on national security wargaming.",
    "Work away from your country of residence for 20 days.",
    "Participation in E-Verify does not limit your right to work.",
    "Two years of experience in PR or a PR agency; act as a good corporate citizen, which is required.",
  ])("leaves out what is about something else: %s", (text) => expect(read(text)).toEqual({ status: "unknown", evidence: [] }));
});

describe("limited offers", () => {
  it.each(["Visa sponsorship is available for engineers only.", "We offer visa sponsorship for senior hires.", "We provide visa sponsorship to EU citizens.", "Visa sponsorship is limited to technical roles.", "We sponsor visas for software engineers."])("%s", (text) => {
    const result = read(text);
    expect(result.status).toBe("unknown");
    expect(result.evidence.map((e) => e.excerpt)).toContain(text);
  });
  it.each(["We offer visa sponsorship for this role.", "We can provide visa sponsorship to the right candidate.", "We offer visa sponsorship for international candidates.", "We provide visa sponsorship to work in the UK."])("%s", (text) => expect(read(text).status).toBe("explicit"));
});

describe("PR and corporate citizens", () => {
  it.each(["You must have PR experience.", "Only PR professionals may apply.", "We must be a good corporate citizen.", "PR agency experience required."])("finds no rule in: %s", (text) => expect(findRequirements(text).workAuthorization).toBeNull());
  it.each(["Only Singaporeans and PRs may apply.", "Singapore PR or citizens only.", "Must be a Singapore citizen / PR."])("finds one in: %s", (text) => expect(findRequirements(text).workAuthorization).toMatchObject({ rule: "citizens_or_pr" }));
});

describe("wishes about years", () => {
  it.each(["Ideally, at least 3 years of experience in consulting.", "We will appreciate your relevant work experience (3+ years).", "At least 3 years of experience in retail will be plus."])("%s", (text) => expect(findRequirements(text).minYears).toMatchObject({ years: 3, preferred: true }));
  it.each(["3 years plus experience in consulting.", "At least 3 years of experience in consulting, ideally abroad."])("%s", (text) => expect(findRequirements(text).minYears).toMatchObject({ years: 3, preferred: false }));
});

describe("what the person is told", () => {
  const person: Seeker = { targetRoles: ["Consultant"], targetIndustries: [], targetLocations: [], targetCountries: ["GB"], nationality: "ID", workAuthorizations: [{ country: "United Kingdom", status: "needs_sponsorship" }, { country: "Poland", status: "needs_sponsorship" }], languages: [], graduationMonth: null, experienceYears: 0, facts: [] };
  const rank = (text: string, country: string, writtenIn?: string | null) =>
    rankPosting({ title: "Graduate Consultant", department: null, countries: [country], sector: null, sponsorship: read(text, [country]), requirements: { ...toStored(findRequirements(text)), writtenIn }, skills: [] }, person);
  it("never says a vacancy is silent when a line could not be read", () => {
    const { group, reasons } = rank("Security clearance or the ability to obtain a clearance.", "GB");
    expect(group).toBe("unverified");
    expect(reasons.join(" ")).not.toMatch(/does not say/);
    expect(reasons[0]).toContain("Security clearance or the ability to obtain a clearance.");
  });
  it("rules out required clearance for someone who needs sponsorship", () => {
    const { group, reasons } = rank("You must have UK security clearance.", "GB");
    expect(group).toBe("excluded");
    expect(reasons[0]).toContain("You must have UK security clearance.");
  });
  it("says when it cannot read the language", () => {
    const reason = rank("Praca z klientami.", "PL", "Polish").reasons[0]!;
    expect(reason).toMatch(/written in Polish/);
    expect(reason).not.toMatch(/does not say/);
    expect(rank("Praca.", "PL", null).reasons[0]).toMatch(/could not tell/);
    expect(rank("Work with clients.", "GB", "English").reasons[0]).toMatch(/does not say/);
  });
  it("knows other scripts", () => {
    expect(textLanguage("私たちは東京でコンサルタントを探しています。".repeat(10))).toBe("Japanese");
    expect(textLanguage("我们正在上海寻找一名顾问加入我们的团队。".repeat(10))).toBe("Chinese");
  });
});

it("does not take a rule for some people for a rule for everyone", () => {
  expect(readRights("It is mandatory to be enrolled at a Dutch university (or EU-university for EU passport holders).")).toMatchObject({ kind: "unsettled" });
  expect(readRights("UAE passport & Family book holder")).toMatchObject({ kind: "citizens" });
});
