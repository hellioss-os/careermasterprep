import { describe, expect, it } from "vitest";
import { readResult } from "@/lib/discovery/leads";

/* The shapes are those of real results. The employers are invented. */
const lead = (url: string, title: string, excerpt = "") => {
  const r = readResult({ url, title, excerpt });
  return r.kind === "lead" ? r.lead : r.kind === "dropped" ? r.reason : r.kind;
};
const GLINT = "ca2c8eb4-0dbc-423c-bcd6-5a9e194ee7fa";

describe("LinkedIn", () => {
  const at = (slug: string, host = "sg") => `https://${host}.linkedin.com/jobs/view/${slug}`;
  it("puts a cut title together from the address, with the place and level of the excerpt", () => {
    expect(lead(`${at("consulting-healthcare-and-life-sciences-graduate-associate-2027-at-contoso-singapore-4456352960")}?trk=public_jobs&refId=x`, "Consulting, Healthcare and Life Sciences | Graduate ...", "Apply for Consulting, Healthcare and Life Sciences | Graduate Associate 2027 at Contoso Singapore in Singapore, Singapore. Full-time Entry level role.")).toEqual({
      platform: "linkedin", externalId: "4456352960", url: at("consulting-healthcare-and-life-sciences-graduate-associate-2027-at-contoso-singapore-4456352960"),
      title: "Consulting, Healthcare and Life Sciences | Graduate Associate 2027", company: "Contoso Singapore", location: "Singapore, Singapore", countries: ["SG"], employmentType: "Full-time", level: "Entry level",
      excerpt: expect.stringContaining("Apply for"),
    });
    expect(lead(at("strategy-consultant-trainee-july-2027-at-fabrikam-partners-1234567"), "Strategy Consultant ...")).toMatchObject({ title: "Strategy Consultant Trainee July 2027", company: "Fabrikam Partners", location: null, countries: ["SG"] });
  });
  it("writes names as the page does, and leaves out a reference number", () => {
    expect(lead(at("graduate-analyst-fintech-%E2%80%93-23024-at-contoso-bank-n-v-4504129757", "nl"), "Graduate Analyst, FinTech bij Contoso Bank N.V.")).toMatchObject({ title: "Graduate Analyst, FinTech", company: "Contoso Bank N.V.", countries: ["NL"] });
    expect(lead(at("business-analyst-graduate-at-contoso-b-corp%E2%84%A2-4504129757", "nl"), "Business Analyst Graduate", "Solliciteer naar Business Analyst Graduate bij Contoso B Corp™ in Amsterdam. Fulltime Instapniveau rol.")).toMatchObject({ company: "Contoso B Corp", location: "Amsterdam", level: "Entry level", employmentType: "Full-time" });
  });
  it("reads the Indonesian page", () => {
    expect(lead(at("business-strategy-associate-at-pt-contoh-global-4499329271", "id"), "Business Strategy Associate di PT Contoh Global", "Lamar Business Strategy Associate di PT Contoh Global, Jakarta. Peran Penuh waktu Tingkat pemula.")).toMatchObject({ company: "PT Contoh Global", location: "Jakarta", countries: ["ID"], employmentType: "Full-time", level: "Entry level" });
  });
  it("does not take a sentence for a place", () => {
    expect(lead(at("graduate-programme-2027-at-contoso-4455621806"), "Graduate Programme 2027", "Join us as a graduate at Contoso in Singapore where you will learn.")).toMatchObject({ location: null, countries: ["SG"] });
  });
  it("drops what it cannot be certain of, and what repeats another employer's vacancy", () => {
    expect(lead(at("analyst-at-large-at-contoso-4455621806"), "Analyst at ...")).toBe("no_title");
    expect(lead(at("analyst-at-large-at-contoso-4455621806"), "Analyst at Large")).toMatchObject({ title: "Analyst at Large", company: "Contoso" });
    expect(lead(at("graduate-analyst-at-x-y-global-4455621806"), "Graduate Analyst")).toBe("no_employer");
    expect(lead(at("graduate-commercial-consultant-at-targetjobs-uk-4502136422", "uk"), "Graduate Commercial Consultant at targetjobs UK")).toBe("no_employer");
    expect(lead(at("consulting-associate-%40-contoso-at-fabrikam-4495135748"), "Consulting Associate @ Contoso at Fabrikam")).toBe("no_employer");
    expect(lead(at("energy-analyst-at-green-careers-4495135748"), "Energy Analyst at Green Careers")).toBe("no_employer");
    expect(lead(at("4455621806"), "Graduate Analyst")).toBe("no_title");
    expect(lead(at("4455621806"), "Contoso hiring Graduate Analyst in London, England, United Kingdom | LinkedIn")).toMatchObject({ company: "Contoso", title: "Graduate Analyst", countries: ["GB"] });
  });
  it("leaves out other work and other levels", () => {
    expect(lead(at("senior-strategy-consultant-at-contoso-4455621806"), "Senior Strategy Consultant at Contoso")).toBe("not_relevant");
    expect(lead(at("site-reliability-engineer-graduate-at-contoso-4455621806"), "Site Reliability Engineer Graduate at Contoso")).toBe("not_relevant");
    expect(lead(at("strategy-analyst-at-contoso-4455621806"), "Strategy Analyst at Contoso", "Apply for Strategy Analyst at Contoso in Singapore. Full-time Mid-Senior level role.")).toBe("not_relevant");
    expect(lead(at("graduate-analyst-at-contoso-4455621806", "www"), "Graduate Analyst at Contoso", "Apply for Graduate Analyst at Contoso in New York, NY. Full-time Entry level role.")).toBe("not_relevant");
  });
  it("reads a bare associate through a consulting firm, and keeps programmes for graduates", () => {
    expect(lead(at("associate-internship-singapore-2027-at-boston-consulting-group-bcg-4439172147"), "Associate, Internship, Singapore (2027) at Boston ...")).toMatchObject({ title: "Associate, Internship, Singapore (2027)", company: "Boston Consulting Group (BCG)" });
    expect(lead(at("associate-at-contoso-4439172147"), "Associate at Contoso")).toBe("not_relevant");
    expect(lead(at("management-trainee-program-at-contoso-4439172147", "id"), "Management Trainee Program di Contoso")).toMatchObject({ company: "Contoso" });
  });
  it("notices a vacancy that no longer takes applications, and what is no vacancy", () => {
    expect(lead(at("graduate-analyst-at-contoso-4455621806"), "Graduate Analyst at Contoso", "No longer accepting applications.")).toBe("closed");
    expect(lead("https://sg.linkedin.com/jobs/consulting-jobs", "1,000+ Consulting jobs")).toBe("not_a_vacancy");
    expect(lead("https://www.linkedin.com/company/contoso", "Contoso")).toBe("not_a_vacancy");
  });
});

describe("Glints", () => {
  const at = (slug: string) => `https://glints.com/id/opportunities/jobs/${slug}/${GLINT}`;
  it("reads the sentence of the excerpt", () => {
    expect(lead(`${at("business-intelligence-analyst-intern")}?utm_referrer=explore`, "Lowongan Business Intelligence Analyst Intern di Contoso ...", "Lowongan kerja Business Intelligence Analyst Intern di Contoso.id. Full time, penempatan di Jakarta Selatan.")).toMatchObject({
      externalId: GLINT, url: at("business-intelligence-analyst-intern"), title: "Business Intelligence Analyst Intern", company: "Contoso.id", location: "Jakarta Selatan", countries: ["ID"], employmentType: "Full-time",
    });
    expect(lead(at("junior-consultant-financial-and-analytics"), "Contoh Consulting - Junior Consultant (Financial & Analytics)", "Lowongan kerja Junior Consultant (Financial & Analytics) di Contoh Consulting. Pengalaman 1 - 3 tahun. Full time, penempatan di .")).toMatchObject({ title: "Junior Consultant (Financial & Analytics)", company: "Contoh Consulting" });
  });
  it("finds the whole name of an employer that the title cuts off", () => {
    expect(lead(at("business-analyst"), "Lowongan Business Analyst di Pt Contoh ...", "Business Analyst. Kontrak. Minimal Sarjana (S1). Pt Contoh Solusi Internasional · Jakarta Utara, DKI Jakarta.")).toMatchObject({ company: "PT Contoh Solusi Internasional", location: "Jakarta Utara, DKI Jakarta" });
    expect(lead(at("business-analyst"), "Lowongan Business Analyst di PT Contoh ...", "Minimal S1.")).toBe("no_employer");
    expect(lead(at("management-trainee"), "Lowongan Management Trainee di PT. Contoh Teknologi, ...", "Deskripsi pekerjaan Management Trainee PT. Contoh Teknologi · Bachelor's Degree")).toMatchObject({ company: "PT Contoh Teknologi" });
    expect(lead(at("junior-business-analyst"), "Junior Business Analyst - Contoh Lentera")).toMatchObject({ company: "Contoh Lentera" });
  });
  it("sees that one has closed", () => expect(lead(at("business-analyst"), "Lowongan Business Analyst di Contoh, (Closed)")).toBe("closed"));
});

describe("Glassdoor", () => {
  it("reads the title and employer from the numbers in the address", () => {
    expect(lead("https://www.glassdoor.co.uk/job-listing/graduate-consultant-fabrikam-JV_IC2671300_KO0,19_KE20,28.htm?jl=1010323943235&utm_source=x", "Fabrikam hiring Graduate Consultant Job in London, England")).toMatchObject({
      externalId: "1010323943235", url: "https://www.glassdoor.co.uk/job-listing/graduate-consultant-fabrikam-JV_IC2671300_KO0,19_KE20,28.htm?jl=1010323943235", title: "Graduate Consultant", company: "Fabrikam", location: "London, England", countries: ["GB"],
    });
  });
  it("does not take the country of the site for that of the vacancy", () => {
    expect(lead("https://www.glassdoor.co.uk/job-listing/graduate-consultant-fabrikam-JV_IC1111_KO0,19_KE20,28.htm?jl=1010323943235", "Graduate Consultant - Fabrikam")).toBe("no_place");
  });
  it("reads the title of the page when the address has nothing", () => {
    expect(lead("https://www.glassdoor.com/job-listing/jv?jl=1010359715450", "Fabrikam hiring Data Analyst Job in Singapore")).toMatchObject({ title: "Data Analyst", company: "Fabrikam", countries: ["SG"] });
    expect(lead("https://www.glassdoor.com/job-listing/jv?jl=1010359715450", "Confidential hiring Data Analyst Job in Singapore")).toBe("no_employer");
    expect(lead("https://www.glassdoor.com/Overview/Working-at-Fabrikam.htm", "Working at Fabrikam")).toBe("not_a_vacancy");
  });
});

describe("what is long gone", () => {
  it("is told by its number or by the year in its title", () => {
    expect(lead("https://www.glassdoor.com/job-listing/jv?jl=1005970075085", "Fabrikam hiring Business Analyst Job in Jakarta")).toBe("old");
    expect(lead("https://sg.jobstreet.com/job/89723322", "Business Analyst | Singapore | Contoso - Jobstreet")).toBe("old");
    expect(lead(`https://glints.com/sg/opportunities/jobs/2019-market-data-analyst-summer-internship/${GLINT}`, "2019 Market Data Analyst - Summer Internship Jobs at Contoso, Singapore ...")).toBe("old");
    expect(lead(`https://glints.com/sg/opportunities/jobs/valuations-analyst/${GLINT}`, "Valuations Analyst Jobs at Contoso Pte. Ltd., Singapore ...")).toMatchObject({ title: "Valuations Analyst", company: "Contoso Pte. Ltd.", countries: ["SG"] });
  });
});

describe("JobStreet and SEEK", () => {
  it("reads the form that names all three, and no other", () => {
    expect(lead("https://sg.jobstreet.com/job/96155902?ref=x", "Business Analyst | Kuala Lumpur | Contoso Group - Jobstreet")).toMatchObject({ externalId: "96155902", url: "https://sg.jobstreet.com/job/96155902", title: "Business Analyst", company: "Contoso Group", location: "Kuala Lumpur", countries: ["MY"] });
    expect(lead("https://sg.jobstreet.com/job/96155902", "Business Analyst | Central Region | Contoso - Jobstreet")).toMatchObject({ countries: ["SG"] });
    expect(lead("https://sg.jobstreet.com/job/96155902", "Contoso - Strategy Analyst - Jobstreet")).toBe("no_employer");
  });
  it("uses nothing where the index shows nothing", () => {
    expect(lead("https://www.seek.com.au/job/95958177", "SEEK", "We would like to show you a description here but the site won’t allow us.")).toBe("no_title");
    expect(lead("https://id.jobstreet.com/id/management-jobs/in-Bandung", "Lowongan Kerja Management di Bandung", "Management Trainee di PT Contoh")).toBe("not_a_vacancy");
  });
});

describe("Indeed", () => {
  const at = "https://uk.indeed.com/viewjob?jk=3cb9ee1dbf3cc617";
  it("seldom names the employer, and is dropped then", () => {
    expect(lead(at, "Graduate Analyst - London - Indeed.com", "Apply for the Graduate Analyst job in London! Learn more.")).toBe("no_employer");
    expect(lead(at, "Graduate Analyst - London", "We are looking for a Graduate Analyst.")).toBe("no_employer");
  });
  it("is kept when the excerpt names it", () => {
    expect(lead(`${at}&from=serp`, "Graduate Analyst - London - Indeed.com", "Fabrikam Partners is looking for a Graduate Analyst.")).toMatchObject({ url: at, title: "Graduate Analyst", company: "Fabrikam Partners", location: "London", countries: ["GB"] });
  });
  it("is not a list or a page about salaries", () => {
    expect(lead("https://uk.indeed.com/q-graduate-l-london-jobs.html", "Graduate jobs in London")).toBe("not_a_vacancy");
    expect(lead("https://uk.indeed.com/career/consultant/salaries/London", "Consultant salary")).toBe("not_a_vacancy");
  });
});

it("hands on what is on other sites, and keeps little of a long excerpt", () => {
  expect(readResult({ url: "https://careers.example.com/jobs/1", title: "Analyst", excerpt: "" })).toEqual({ kind: "elsewhere", url: "https://careers.example.com/jobs/1" });
  expect(readResult({ url: "https://notlinkedin.com/jobs/view/1", title: "Analyst", excerpt: "" }).kind).toBe("elsewhere");
  const long = lead("https://sg.linkedin.com/jobs/view/graduate-analyst-at-contoso-4455621806", "Graduate Analyst at Contoso", `[Skip](https://example.com/x) # About ${"words ".repeat(500)}`);
  expect(long).toMatchObject({ excerpt: expect.stringMatching(/^Skip About words/) });
  expect((long as { excerpt: string }).excerpt.length).toBeLessThanOrEqual(600);
});
