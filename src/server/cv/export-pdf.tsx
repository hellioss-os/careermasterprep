import "server-only";
import { readFile } from "node:fs/promises";
import path from "node:path";
import { Document, Font, Page, renderToBuffer, StyleSheet, Text, View } from "@react-pdf/renderer";
import { printable } from "@/lib/cv/content";
import type { CvContent } from "@/lib/domain/cv";

/** The built-in PDF fonts have no letters such as ł, ş or ễ, so the app carries its own (SIL Open Font License). */
let fonts: Promise<void> | undefined;
async function loadFonts() {
  const load = async (file: string) => `data:font/ttf;base64,${(await readFile(path.join(process.cwd(), "src/server/cv/fonts", file))).toString("base64")}`;
  const [regular, bold] = await Promise.all([load("NotoSans-Regular.ttf"), load("NotoSans-Bold.ttf")]);
  Font.register({ family: "Noto Sans", fonts: [{ src: regular }, { src: bold, fontWeight: 700 }] });
  // No hyphens: they would put a break inside words that an applicant system looks for. Only a word too long for a line is cut.
  Font.registerHyphenationCallback((word) => (word.length > 45 ? (word.match(/.{1,45}/gu) ?? [word]) : [word]));
}

const s = StyleSheet.create({
  page: { fontFamily: "Noto Sans", fontSize: 10, lineHeight: 1.35, color: "#111111", paddingVertical: 48, paddingHorizontal: 54 },
  name: { fontSize: 18, fontWeight: 700, lineHeight: 1.25 },
  contact: { marginTop: 2 },
  summary: { marginTop: 8 },
  sectionTitle: { fontSize: 12, fontWeight: 700, color: "#172B4D", marginTop: 13, marginBottom: 4, paddingBottom: 2, borderBottomWidth: 0.75, borderBottomColor: "#172B4D" },
  entry: { marginTop: 5 },
  row: { flexDirection: "row", justifyContent: "space-between" },
  heading: { fontWeight: 700, flexGrow: 1, flexShrink: 1, flexBasis: 0, paddingRight: 12 },
  dates: { flexShrink: 0, maxWidth: "45%", textAlign: "right" },
  bullet: { flexDirection: "row", marginTop: 1.5 },
  dot: { width: 12, paddingLeft: 3 },
  bulletText: { flexGrow: 1, flexShrink: 1, flexBasis: 0 },
});

function CvPdf({ cv }: { cv: CvContent }) {
  return (
    <Document title={cv.fullName ? `${cv.fullName} CV` : "CV"} author={cv.fullName || undefined}>
      <Page size="A4" style={s.page}>
        {cv.fullName ? <Text style={s.name}>{cv.fullName}</Text> : null}
        {cv.contactLine ? <Text style={s.contact}>{cv.contactLine}</Text> : null}
        {cv.summary.text ? <Text style={s.summary}>{cv.summary.text}</Text> : null}
        {cv.sections.map((section) => (
          <View key={section.id}>
            <Text style={s.sectionTitle} minPresenceAhead={40}>
              {section.title}
            </Text>
            {section.entries.map((entry) => {
              const main = entry.heading || entry.organization;
              const second = entry.heading ? entry.organization : "";
              return (
                <View key={entry.id} style={main || entry.dates ? s.entry : {}}>
                  {main || entry.dates ? (
                    <View style={s.row} wrap={false} minPresenceAhead={26}>
                      <Text style={s.heading}>{main}</Text>
                      {entry.dates ? <Text style={s.dates}>{entry.dates}</Text> : null}
                    </View>
                  ) : null}
                  {second ? <Text minPresenceAhead={entry.bullets.length ? 14 : 0}>{second}</Text> : null}
                  {entry.bullets.map((bullet) => (
                    <View key={bullet.id} style={s.bullet} wrap={false}>
                      <Text style={s.dot}>•</Text>
                      <Text style={s.bulletText}>{bullet.text}</Text>
                    </View>
                  ))}
                </View>
              );
            })}
          </View>
        ))}
      </Page>
    </Document>
  );
}

export async function renderPdf(content: CvContent): Promise<Uint8Array> {
  fonts ??= loadFonts();
  await fonts.catch((error) => {
    fonts = undefined;
    throw error;
  });
  return new Uint8Array(await renderToBuffer(<CvPdf cv={printable(content)} />));
}

/** Characters the PDF font has no shape for. They would print as empty boxes. */
const COVERED = /[\t\n\u0020-\u007e\u00a0-\u024f\u0300-\u0377\u037a-\u037f\u0384-\u038a\u038c\u038e-\u03a1\u03a3-\u03e1\u03f0-\u04ff\u1e00-\u1eff\u2010-\u2015\u2018-\u201e\u2020-\u2022\u2026\u2030\u2032\u2033\u2039\u203a\u2044\u20a0-\u20bf\u2116\u2122\u2212]/gu;
export const unprintable = (text: string) => [...new Set(text.replace(COVERED, ""))];
