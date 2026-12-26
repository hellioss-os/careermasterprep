import { describe, expect, it } from "vitest";
import type { Stage } from "@/lib/domain/stages";
import { canSuggest, classifyMessage } from "@/lib/messages/classify";

const read = (body: string, current: Stage = "preparing", subject = "") => classifyMessage({ subject, body }, current);

describe("clear signals", () => {
  it.each<[Stage, string]>([
    ["rejected", "Thank you for applying. We will be moving forward with other candidates."],
    ["rejected", "After careful review, you have not been selected for this role."],
    ["rejected", "Unfortunately we are unable to proceed with your application."],
    ["rejected", "We have decided not to continue with your application."],
    ["rejected", "We regret to inform you that the role is closed."],
    ["rejected", "Your application will not be progressing to the next round."],
    ["rejected", "The position has been filled."],
    ["rejected", "Unfortunately, we won't be inviting you to interview."],
    ["rejected", "We are not able to offer you a position at this time."],
    ["rejected", "Your application was unsuccessful."],
    ["rejected", "Unfortunately you have not been successful this time."],
    ["rejected", "You did not pass the online assessment."],
    ["rejected", "Mohon maaf, kami belum dapat melanjutkan proses lamaran Anda."],
    ["rejected", "Dengan berat hati kami sampaikan bahwa Anda tidak lolos seleksi."],
    ["offer", "We are pleased to offer you the position of Business Analyst."],
    ["offer", "We would like to extend an offer to join our Jakarta office."],
    ["offer", "Your offer letter is attached."],
    ["offer", "Terlampir surat penawaran kerja untuk posisi Analis."],
    ["offer", "Berikut kami kirimkan offering letter untuk Anda tanda tangani."],
    ["assessment", "Please complete your online assessment by Friday."],
    ["assessment", "Please complete your numerical assessment by Friday."],
    ["assessment", "Your test is here: https://www.hackerrank.com/test/abc"],
    ["assessment", "The next step is a numerical reasoning test."],
    ["assessment", "Anda dijadwalkan mengikuti psikotes pada hari Senin."],
    ["assessment", "Silakan mengerjakan tes online melalui tautan berikut."],
    ["interview", "We would like to invite you to interview with our team."],
    ["interview", "You have been invited to a first interview."],
    ["interview", "Can we schedule a call for Tuesday?"],
    ["interview", "Congratulations, you are through to the final round."],
    ["interview", "Your case interview is on Monday at 10:00."],
    ["interview", "Berikut undangan wawancara untuk posisi Konsultan."],
    ["interview", "Kami mengundang Anda untuk mengikuti sesi wawancara."],
    ["screening", "Your application is currently under review."],
    ["screening", "Our recruiters are reviewing your application."],
    ["screening", "Your profile is now being considered by the hiring team."],
    ["screening", "Lamaran Anda sedang ditinjau oleh tim kami."],
    ["submitted", "We've received your application."],
    ["submitted", "We’ve received your application."],
    ["submitted", "Thank you for applying to Northgate."],
    ["submitted", "Lamaran Anda telah kami terima."],
  ])("suggests %s for: %s", (stage, body) => {
    const result = read(body);
    expect(result).toMatchObject({ stage, confidence: "high" });
    expect(body).toContain(result!.quote);
  });
});

describe("order", () => {
  it("puts a rejection ahead of everything else", () => {
    const body = "Thank you for applying and for completing the online assessment. We enjoyed your case interview. However, we have decided not to continue.";
    expect(read(body)).toMatchObject({ stage: "rejected", quote: "However, we have decided not to continue." });
  });
  it("prefers the invitation to the thanks", () => {
    expect(read("Thank you for applying. We would like to invite you to interview.")).toMatchObject({ stage: "interview" });
  });
  it("does not read a finished assessment as a new one", () => {
    expect(read("Thank you for completing the online assessment. We would like to invite you to an interview.")).toMatchObject({ stage: "interview" });
    expect(read("Following your online assessment, please schedule a call with us.")).toMatchObject({ stage: "interview" });
    expect(read("Thank you for completing the online assessment.")).toBeNull();
    expect(read("Terima kasih telah mengikuti psikotes.")).toBeNull();
  });
  it("trusts a clear signal over a conditional one", () => {
    expect(read("We have received your application. If selected, you will be invited to interview.")).toMatchObject({ stage: "submitted", confidence: "high" });
  });
});

describe("traps", () => {
  it.each([
    "We are moving forward with your application.",
    "We offer great benefits and a flexible workplace.",
    "We are pleased to offer you a discount on our course.",
    "We are unable to proceed until you upload your transcript.",
    "Kami tidak dapat melanjutkan sebelum Anda mengunggah transkrip.",
    "We are unable to offer you feedback on your answers.",
    "You have not selected an interview slot yet.",
    "This is not an offer letter.",
    "We have not received your application.",
    "This role is onsite in Jakarta.",
    "We cannot schedule a call this week.",
    "The position has not been filled.",
    "Hope you are well.",
    "",
  ])("suggests nothing for: %s", (body) => expect(read(body)).toBeNull());

  it.each<[Stage, string]>([
    ["interview", "If selected, you will be invited to interview."],
    ["interview", "Shortlisted candidates will be invited to a case interview."],
    ["interview", "Jika lolos, Anda akan menerima undangan wawancara."],
    ["assessment", "You may be asked to complete an online assessment."],
    ["offer", "Once all checks are complete, you will receive an offer letter."],
    ["rejected", "If you do not hear from us in two weeks, you have not been selected."],
    ["rejected", "We regret to inform you that Tuesday's meeting must be rescheduled."],
    ["assessment", "You have not yet completed your online assessment."],
  ])("is only a low-confidence %s for: %s", (stage, body) => expect(read(body)).toMatchObject({ stage, confidence: "low" }));

  it("reads an offer of an interview as an interview", () => {
    expect(read("We are pleased to offer you an interview next week.")).toMatchObject({ stage: "interview", confidence: "high" });
  });
  it("does not take the month of May for a condition", () => {
    expect(read("On 4 May we would like to invite you to interview.")).toMatchObject({ confidence: "high" });
  });
  it("keeps a condition in one sentence from weakening the next", () => {
    expect(read("If you have questions, reply here. We would like to invite you to interview.")).toMatchObject({ confidence: "high" });
  });
  it("does not trust words far below the opening", () => {
    expect(read(`${"We build things. ".repeat(120)}Read about the case interview.`)).toMatchObject({ confidence: "low" });
  });
});

describe("text as people paste it", () => {
  it("matches across line breaks and quotes the original", () => {
    const body = "Dear Ayu,\n\nWe are sorry, but we will be moving\nforward with   other\r\ncandidates.\n\nRegards";
    const result = read(body);
    expect(result).toMatchObject({ stage: "rejected", confidence: "high" });
    expect(body).toContain(result!.quote);
    expect(result!.quote).not.toContain("Dear");
    expect(result!.quote).not.toContain("Regards");
  });
  it("matches Indonesian across line breaks and in capitals", () => {
    expect(read("MOHON MAAF, LAMARAN ANDA\nTIDAK\nLOLOS")).toMatchObject({ stage: "rejected" });
  });
  it("reads the subject", () => {
    expect(read("See attached.", "submitted", "Undangan Wawancara - Analis")).toMatchObject({ stage: "interview", confidence: "high" });
  });
  it("is unsure about a subject inherited by a reply", () => {
    expect(read("See attached.", "submitted", "Re: Interview invitation")).toMatchObject({ confidence: "low" });
  });
  it("ignores the earlier messages quoted under a reply", () => {
    expect(read("Noted, thanks.\n\nOn Mon, 4 Jan 2027 at 10:00, HR wrote:\nWe would like to invite you to interview.")).toBeNull();
    expect(read("Noted, thanks.\n> We would like to invite you to interview.")).toBeNull();
  });
  it("keeps the quote short in one endless sentence", () => {
    const body = `${"word ".repeat(200)}we would like to invite you to interview ${"word ".repeat(200)}`;
    const result = read(body)!;
    expect(result.quote.length).toBeLessThanOrEqual(300);
    expect(result.quote).toContain("invite you to interview");
    expect(body).toContain(result.quote);
  });
  it("stays fast on a long message", () => {
    const start = performance.now();
    read("we are not able to complete your the an ".repeat(500));
    expect(performance.now() - start).toBeLessThan(500);
  });
});

describe("current stage", () => {
  it("never suggests the current stage or a step back", () => {
    expect(read("Your case interview is on Monday.", "interview")).toBeNull();
    expect(read("Please complete your online assessment.", "interview")).toBeNull();
    expect(read("Thank you for applying.", "submitted")).toBeNull();
  });
  it("does not fall back to a weak signal when the clear one is old news", () => {
    expect(read("We have received your application. If selected, you will be invited to interview.", "submitted")).toBeNull();
  });
  it("suggests screening after submitting, and never back to it", () => {
    const body = "Thank you for applying. Your application is under review.";
    expect(read(body, "submitted")).toMatchObject({ stage: "screening" });
    expect(read(body, "prepared")).toMatchObject({ stage: "screening" });
    for (const stage of ["screening", "assessment", "interview", "offer"] as const) expect(read(body, stage)).toBeNull();
    expect(read("We have received your application and will review it soon.", "submitted")).toBeNull();
    expect(read("If your application is under review, you will hear from us.", "submitted")).toMatchObject({ confidence: "low" });
  });
  it("can suggest rejected from any active stage", () => {
    expect(read("The position has been filled.", "offer")).toMatchObject({ stage: "rejected" });
  });
  it("suggests nothing for a closed application", () => {
    for (const stage of ["accepted", "rejected", "withdrawn"] as const) expect(read("Your offer letter is attached.", stage)).toBeNull();
  });
  it("never allows accepted or withdrawn", () => {
    expect(canSuggest("offer", "accepted")).toBe(false);
    expect(canSuggest("submitted", "withdrawn")).toBe(false);
  });
});
