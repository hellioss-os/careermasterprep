import { describe, expect, it } from "vitest";
import { countriesOf } from "@/lib/discovery/countries";
import { readJobPage, statedDeadline } from "@/lib/discovery/job-page";

const URL_ = "https://careers.example.com/job/1";
const text = "You will help clients of our strategy team answer difficult questions, prepare analyses and present what you found. ".repeat(3).trim();
const ld = (more: Record<string, unknown> = {}) => ({
  "@context": "http://schema.org",
  "@type": "JobPosting",
  title: "Associate Consultant",
  description: `<p>${text}</p>`,
  datePosted: "2026-12-10",
  validThrough: "2027-01-31T23:59:59",
  employmentType: "FULL_TIME",
  hiringOrganization: { "@type": "Organization", name: "Example Advisory" },
  jobLocation: { "@type": "Place", address: { "@type": "PostalAddress", addressLocality: "Singapore", addressCountry: "Singapore" } },
  ...more,
});
const page = (data: unknown, body = "") => `<html><head><title>x</title><script type="application/ld+json">${JSON.stringify(data)}</script></head><body><main>${body}</main></body></html>`;

/** The structure SuccessFactors sites publish. */
const micro = (more = "", title = '<h1><span itemprop="title">Junior Consultant</span></h1>', address = '<meta itemprop="streetAddress" content="Jakarta, ID, 12190">') => `<html><body>
<nav><a href="/">Home</a></nav>
<div class="jobDisplayShell" itemscope="itemscope" itemtype="http://schema.org/JobPosting">
<span itemprop="jobLocation" itemscope itemtype="http://schema.org/Place"><span itemprop="address" itemscope itemtype="http://schema.org/PostalAddress">${address}</span></span>
<meta itemprop="datePosted" content="Wed Dec 16 02:01:00 UTC 2026"><meta itemprop="hiringOrganization" content="Example Advisory">${more}
${title}<span itemprop="description"><p>${text}</p><ul><li>First <span>inner</span> point</li></ul></span>
</div><p>Similar jobs</p></body></html>`;

describe("a vacancy on an employer's own page", () => {
  it("is read from JSON-LD", () => {
    expect(readJobPage(page(ld()), URL_)).toEqual({
      title: "Associate Consultant",
      company: "Example Advisory",
      places: [{ text: "Singapore", country: "Singapore" }],
      employmentType: "Full-time",
      department: null,
      postedOn: "2026-12-10",
      deadline: "2027-01-31",
      description: text,
      url: URL_,
    });
  });

  it("is read from microdata", () => {
    const job = readJobPage(micro('<meta itemprop="validThrough" content="Tue Jan 12 23:00:00 UTC 2027">'), URL_)!;
    expect(job).toMatchObject({ title: "Junior Consultant", company: "Example Advisory", postedOn: "2026-12-16", deadline: "2027-01-12", places: [{ text: "Jakarta, ID, 12190", country: "ID" }] });
    expect(job.description).toContain("- First inner point");
    expect(job.description).not.toContain("Similar jobs");
  });

  it("takes a title that is marked twice once, and one outside the marked part from the heading", () => {
    const twice = '<h1><span itemprop="title">Junior Consultant</span></h1><div><span itemprop="title">Junior Consultant</span></div>';
    expect(readJobPage(micro("", twice), URL_)?.title).toBe("Junior Consultant");
    expect(readJobPage(micro("", "").replace("<nav>", "<h1>Graduate Analyst</h1><nav>"), URL_)?.title).toBe("Graduate Analyst");
  });

  it("keeps every place with its country", () => {
    const one = (city: string) => `<meta itemprop="addressLocality" content="${city}"><meta itemprop="addressCountry" content="PL">`;
    const split = "</span><span itemprop=\"address\" itemscope itemtype=\"http://schema.org/PostalAddress\">";
    const job = readJobPage(micro("", undefined, one("Katowice") + split + one("Warszawa")), URL_)!;
    expect(job.places).toEqual([{ text: "Katowice, PL", country: "PL" }, { text: "Warszawa, PL", country: "PL" }]);
    expect(readJobPage(page(ld({ jobLocation: { address: { addressLocality: "Singapore", addressRegion: "unavailable", addressCountry: "Singapore" } } })), URL_)!.places).toEqual([{ text: "Singapore", country: "Singapore" }]);
  });

  it("leaves out a region that is only the start of the town or a number", () => {
    for (const addressRegion of ["Sing", "01"]) expect(readJobPage(page(ld({ jobLocation: { address: { addressLocality: "Singapore", addressRegion, addressCountry: "SG" } } })), URL_)!.places).toEqual([{ text: "Singapore, SG", country: "SG" }]);
  });

  it.each([
    ["Sydney, NSW, AU, 2000", "AU"],
    ["Makati, PH", "PH"],
    ["SG", "SG"],
    ["Dubai, ARE", "AE"],
    ["London, GB, SE1 2AF", "GB"],
  ])("knows the country of %s", (place, code) => {
    expect(countriesOf(readJobPage(micro("", undefined, `<meta itemprop="streetAddress" content="${place}">`), URL_)!.places)).toEqual([code]);
  });

  it("knows a template that names only its parts", () => {
    const html = `<div class="jobDisplayShell" itemscope="itemscope"><h1><span itemprop="title">Consultant Restructuring -</span></h1><span itemprop="description">${text}</span>
      <span data-careersite-propertyid="dept">Strategy</span><span data-careersite-propertyid="location"><p>München</p></span></div>`;
    expect(readJobPage(html, URL_)).toMatchObject({ title: "Consultant Restructuring", department: "Strategy", places: [{ text: "München", country: null }] });
  });

  it("uses a labelled place when the data has none, and not that of a similar vacancy", () => {
    const body = `<p>Location(s):</p><p>London, United Kingdom</p><p>${text}</p><p>Location:</p><p>Manila, Philippines</p>`;
    expect(readJobPage(page(ld({ jobLocation: undefined }), body), URL_)?.places).toEqual([{ text: "London, United Kingdom", country: null }]);
    expect(readJobPage(page(ld({ jobLocation: undefined }), `<p>${text}</p>`), URL_)?.places).toEqual([]);
  });

  it.each([
    ["a list", page([ld(), ld({ title: "Analyst" }), ld({ title: "Intern" })], "<h1>All jobs</h1>")],
    ["an expired page", page(ld(), `<p>This job is no longer available.</p><p>${text}</p>`)],
    ["a sign-in page", "<html><body><form><input type=password></form></body></html>"],
    ["a page without data", `<html><body><h1>Associate Consultant</h1><p>${text}</p></body></html>`],
    ["data without a text", page(ld({ description: "" }))],
    ["data without a title", page(ld({ title: undefined }))],
    ["nothing", ""],
  ])("%s is not a vacancy", (_, html) => {
    expect(readJobPage(html, URL_)).toBeNull();
  });

  it("does not take words inside the text for the end of the vacancy", () => {
    expect(readJobPage(page(ld(), `<h1>Associate Consultant</h1><p>${text}</p><p>We review until the role is filled. Once the position is closed we tell everyone.</p>`), URL_)).not.toBeNull();
  });

  it("stays quick with broken markup", () => {
    const started = Date.now();
    readJobPage(`<div itemscope itemtype="http://schema.org/JobPosting">${'<span itemprop="title"'.repeat(50_000)}`, URL_);
    readJobPage(`<div itemscope itemtype="http://schema.org/JobPosting">${'<span itemprop="title">'.repeat(50_000)}`, URL_);
    expect(Date.now() - started).toBeLessThan(3000);
  });
});

describe("the last day to apply", () => {
  it("is not a date the system filled in", () => {
    expect(statedDeadline({ postedOn: "2026-12-10", deadline: "2027-01-31" })).toBe("2027-01-31");
    expect(statedDeadline({ postedOn: "2026-10-23", deadline: "2027-04-21" })).toBeNull();
    expect(statedDeadline({ postedOn: null, deadline: "2027-04-21" })).toBe("2027-04-21");
  });
});
