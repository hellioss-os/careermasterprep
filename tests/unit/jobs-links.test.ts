import { describe, expect, it } from "vitest";
import { isPublicAddress } from "@/lib/jobs/address";
import { canonicalUrl, dedupeKey, isNoFetchSite, parseJobUrl } from "@/lib/jobs/links";

const job = { url: null, company: null, title: null, location: null, description: "" };
const canon = (s: string) => canonicalUrl(parseJobUrl(s)!);

describe("links", () => {
  it.each([
    ["HTTPS://Careers.Example.COM/jobs/12/?utm_source=x&gclid=1#apply", "https://careers.example.com/jobs/12"],
    ["https://example.com/?b=2&a=1&ref=mail", "https://example.com/?a=1&b=2"],
    ["https://example.com:443/", "https://example.com"],
    ["https://boards.example.com/acme?gh_jid=77&gh_src=abc", "https://boards.example.com/acme?gh_jid=77"],
    ["https://example.com/#/job/12", "https://example.com/#/job/12"],
  ])("cleans %s", (from, to) => expect(canon(from)).toBe(to));

  it("accepts only web links", () => {
    for (const bad of ["javascript:alert(1)", "file:///etc/passwd", "ftp://example.com", "not a link", "localhost", ""]) expect(parseJobUrl(bad)).toBeNull();
    expect(parseJobUrl("example.com/jobs/1")?.href).toBe("https://example.com/jobs/1");
  });

  it("knows the sites it must not fetch", () => {
    for (const host of ["glints.com", "employers.glints.com", "id.jobstreet.com", "sg.jobstreet.com", "www.jobstreet.co.id", "www.seek.com.au", "au.seek.com", "hk.jobsdb.com", "www.linkedin.com", "id.linkedin.com", "LINKEDIN.COM.", "lnkd.in", "id.indeed.com", "indeed.co.uk", "sg.indeed.com", "glassdoor.sg", "www.glassdoor.com.au"])
      expect(isNoFetchSite(host), host).toBe(true);
    for (const host of ["careers.example.com", "seek.example.com", "glintsolar.com", "careers.seekltd.example", "notlinkedin.com", "linkedin.com.example.org", "indeedjobs.example"]) expect(isNoFetchSite(host), host).toBe(false);
  });
});

describe("duplicates", () => {
  it("matches the same link however it was shared", () => {
    expect(dedupeKey({ ...job, url: "http://example.com/a/?utm_medium=mail" })).toBe(dedupeKey({ ...job, url: "https://EXAMPLE.com/a#top", title: "Other" }));
    expect(dedupeKey({ ...job, url: "https://example.com/a?id=1" })).not.toBe(dedupeKey({ ...job, url: "https://example.com/a?id=2" }));
  });
  it("falls back to company, title and location", () => {
    const a = { ...job, company: "Café  Nord", title: "Business Analyst", location: "Jakarta" };
    expect(dedupeKey(a)).toBe(dedupeKey({ ...a, company: "cafe nord", title: "Business-Analyst", description: "different" }));
    expect(dedupeKey(a)).not.toBe(dedupeKey({ ...a, location: "Singapore" }));
  });
  it("does not treat two unnamed jobs as the same", () => {
    expect(dedupeKey({ ...job, description: "One" })).not.toBe(dedupeKey({ ...job, description: "Two" }));
  });
  it("keeps keys short enough to index", () => {
    expect(dedupeKey({ ...job, url: `https://example.com/${"a".repeat(1900)}` }).length).toBeLessThan(100);
  });
});

describe("addresses", () => {
  it.each([
    "0.0.0.0", "10.1.2.3", "100.64.0.1", "100.100.100.200", "127.0.0.1", "127.9.9.9", "169.254.169.254", "172.16.0.1", "172.31.255.255", "192.168.1.1", "192.0.0.192",
    "198.18.0.1", "224.0.0.1", "240.0.0.1", "255.255.255.255", "168.63.129.16", "::", "::1", "::ffff:8.8.8.8", "::ffff:127.0.0.1", "::ffff:7f00:1", "64:ff9b::a00:1",
    "fe80::1", "fe80::1%eth0", "fc00::1", "fd00:ec2::254", "ff02::1", "2001:db8::1", "2001::1", "2002:7f00:1::", "example.com", "",
  ])("refuses %s", (ip) => expect(isPublicAddress(ip)).toBe(false));
  it.each(["8.8.8.8", "172.32.0.1", "100.63.255.255", "100.128.0.1", "2606:4700::1111", "2a00:1450:4001::1"])("allows %s", (ip) => expect(isPublicAddress(ip)).toBe(true));
});
