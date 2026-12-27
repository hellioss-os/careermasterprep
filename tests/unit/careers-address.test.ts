import { describe, expect, it } from "vitest";
import { CAREER_SITES } from "@/content/sources/careers";
import { BOARDS } from "@/content/sources/boards";
import { askingForMore, isCounterWork, placeInAddress, vacancyId, wordsIn, workBehind, worthReading } from "@/lib/discovery/career-address";
import { searchOnlyPlatform } from "@/lib/discovery/search-only";

const WD = "https://example.wd3.myworkdayjobs.com/Campus/job";
const SF = "https://careers.example.com/job";

describe("the address of a vacancy", () => {
  it.each([
    [`${WD}/Jakarta/Consulting-Intern_782440WD`, "782440WD"],
    [`${WD}/Melbourne/Golden-Ticket_JR-10172014`, "JR-10172014"],
    [`${WD}/India/Reward-Lead_R-266797-2`, "R-266797-2"],
    [`${SF}/Sydney-Consultant-NSW-2000/1454955133/`, "1454955133"],
    ["https://careers.example.com/global/en/job/58627/Consultant-Singapore-2027", "58627"],
    ["https://careers.example.com/en/job/jakarta/management-trainee/34155/104698731568", "104698731568"],
    ["https://careers.example.com/careers/job/563774612942071-consultant-guangzhou?domain=example.com", "563774612942071"],
    ["https://www.example.com/sg-en/careers/jobdetails?id=R00249196_en", "R00249196"],
    ["https://careers.example.com/jobs/graduate-analyst-london", "/jobs/graduate-analyst-london"],
  ])("%s keeps the name %s", (url, id) => {
    expect(vacancyId(url)).toBe(id);
  });

  it("stays the same when the title is corrected", () => {
    expect(vacancyId(`${WD}/Jakarta/Consulting-Intern_1WD`)).toBe(vacancyId(`${WD}/Jakarta/Consulting-Internship_1WD`));
  });

  it("gives its words", () => {
    expect(wordsIn(`${WD}/Singapore---Jurong/Business-Analyst---Intern_JR-1`)).toBe("Singapore Jurong / Business Analyst Intern");
    expect(wordsIn("https://www.example.com/sg-en/careers/jobdetails?id=R00249196_en")).toBe("");
  });

  it.each([
    [`${SF}/Jakarta-Junior-Consultant-Supply-Chain-12190/1/`, 3],
    [`${WD}/Singapore/Strategy-Summer-Internship_1WD`, 3],
    [`${SF}/Associate%2C-Business-Consulting-Finance-048583/1/`, 2],
    [`${SF}/Zurich-Consultant-Client-Tax-Reporting-8005/1/`, 1],
    [`${SF}/%E6%9D%B1%E4%BA%AC-%E3%82%B3%E3%83%B3%E3%82%B5%E3%83%AB/1/`, 0],
    ["https://www.example.com/sg-en/careers/jobdetails?id=R1_en", 0],
    [`${SF}/London-Senior-Consultant-SE1-2AF/1/`, null],
    [`${SF}/Paris-Consultant-Exp%C3%A9riment%C3%A9-HF-92037/1/`, null],
    [`${SF}/London-Java-Developer/1/`, null],
    [`${SF}/Chennai-Analyst-TN-600113/1/`, null],
    [`${SF}/Bogot%C3%A1-Analista-Comercial/1/`, null],
    [`${SF}/Bridgewater-Marketing-Analyst-NJ-08807/1/`, null],
    [`${SF}/Singapore-SR&T-AnalystConsultant%2C-MA-Transaction-Diligence-SG/1/`, 3],
    [`${SF}/Singapore-Tax-&-Legal-Intern-Business-Tax-%28Summer-2027%29/1/`, 3],
    ["https://careers.example.com/careers/job/563774612942071-officer-global-markets-operations-jakarta-west-java-indonesia", 1],
    [`${SF}/Milano-Consultant-Junior-MI-20123/1/`, 3],
  ])("%s is worth %s", (url, worth) => {
    expect(worthReading(url)).toBe(worth);
  });
});

describe("the place in an address", () => {
  it("is what stands before the title", () => {
    expect(placeInAddress(`${SF}/Hamburg-Global-Transport-Consultant-HH-20457/1379719255/`, "Global Transport Consultant")).toEqual({ text: "Hamburg", country: "DE" });
    expect(placeInAddress(`${SF}/Selangor-Commercial-Management-Trainee-10/1371245100/`, "Commercial Management Trainee")).toEqual({ text: "Selangor", country: "MY" });
  });
  it("is not made up", () => {
    expect(placeInAddress(`${SF}/South-West-Oral-Care-Consultant/1/`, "Oral Care Consultant")).toBeNull();
    expect(placeInAddress(`${SF}/Global-Transport-Consultant/1/`, "Global Transport Consultant")).toBeNull();
    expect(placeInAddress(`${SF}/London-Analyst/1/`, "Something Else Entirely")).toBeNull();
  });
});

describe("titles", () => {
  it("knows who is meant by a bare one", () => {
    expect(workBehind("Associate", "consulting")).toBe("Consulting");
    expect(workBehind("Management Trainee 2027", "consumer goods")).toBe("Commercial");
    expect(workBehind("2027 Graduate Programme", "finance")).toBe("Finance");
    expect(workBehind("Intern, Chemistry Lab", "consumer goods")).toBeNull();
    expect(workBehind("Design & Video Creative Associate", "consulting")).toBeNull();
    expect(workBehind("Graduate Programme", "energy")).toBeNull();
  });
  it("knows shop and shift work under an office word", () => {
    for (const title of ["Casual Merchandiser - Brisbane North", "Banking Consultant, Cooktown QLD", "Retail Sales & Service Consultant", "Operations Apprentice"]) expect(isCounterWork(title)).toBe(true);
    for (const title of ["Management Consultant, Retail", "Merchandising Analyst", "Business Banking Analyst", "Operations Associate"]) expect(isCounterWork(title)).toBe(false);
  });
  it("knows who has years behind them", () => {
    expect(askingForMore("Supervising Associate, Audit")).toBe(true);
    expect(askingForMore("Consultant Expérimenté H/F")).toBe(true);
    expect(askingForMore("Stage - Assistant Chef de Projet")).toBe(false);
    expect(askingForMore("Graduate Consultant")).toBe(false);
  });
});

describe("the list of sites", () => {
  it("names each once, on its own site and never on a job board", () => {
    expect(new Set(CAREER_SITES.map((s) => s.board)).size).toBe(CAREER_SITES.length);
    for (const site of CAREER_SITES) {
      for (const url of site.sitemaps) {
        expect(new URL(url).protocol).toBe("https:");
        expect(searchOnlyPlatform(new URL(url).hostname)).toBeNull();
        expect(/\.myworkday(jobs|site)\.com\//.test(url)).toBe(site.platform === "workday");
      }
      expect(new Set(site.sitemaps.map((u) => new URL(u).hostname)).size).toBe(1);
    }
    expect(BOARDS.map((b) => b.board)).toEqual(expect.not.arrayContaining(CAREER_SITES.map((s) => s.board)));
  });
});
