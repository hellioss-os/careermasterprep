import type { CvTemplate } from "@/lib/domain/preparation";
import type { BlockKind } from "./blocks";

/** Loosest and tightest distance, in points from one baseline to the next. Measured: see docs/CV_TEMPLATE_SPEC.md. */
type Gap = readonly [loose: number, tight: number];
export type BlockStyle = {
  size: number;
  /** Baseline to baseline inside the block. */
  pitch: number;
  x: number;
  align?: "center" | "justify";
  /** Where the bullet sits, for blocks that have one. */
  dot?: number;
};
export type TemplateSpec = {
  pages: number | null;
  left: number;
  right: number;
  /** Where dates and places end. */
  dateRight: number;
  firstBaseline: number;
  /** First baseline of the pages after the first. */
  nextBaseline: number;
  lastBaseline: number;
  /** Body sizes to try, largest first. The last one is the floor. */
  body: readonly number[];
  rule: { below: number; width: number; color: string };
  linkColor: string;
  dotSize: number;
  dot: string;
  blocks: Record<BlockKind, BlockStyle>;
  /** `previous>next`, then `>next`, then `*`. */
  gaps: Record<string, Gap>;
};

/** Arial sets single spacing at 1.15 times the size. */
const body = 9.5;
const pitch = 10.93;

const onePage: TemplateSpec = {
  pages: 1,
  left: 28.5,
  right: 566.2,
  dateRight: 549.3,
  firstBaseline: 46.8,
  nextBaseline: 46.8,
  lastBaseline: 812,
  body: [body, 9.25, 9],
  rule: { below: 3, width: 2, color: "#000000" },
  linkColor: "#145499",
  dotSize: 9.5,
  dot: "•",
  blocks: {
    name: { size: 20, pitch: 23, x: 28.5, align: "center" },
    contact: { size: body, pitch, x: 28.5, align: "center" },
    summary: { size: body, pitch, x: 28.5 },
    heading: { size: 11, pitch: 12.6, x: 28.5 },
    org: { size: 10, pitch: 11.5, x: 28.5 },
    role: { size: body, pitch, x: 28.5 },
    bullet: { size: body, pitch, x: 47.4, dot: 36.6 },
    item: { size: body, pitch, x: 47.4, dot: 36.6 },
    text: { size: body, pitch, x: 28.5 },
    label: { size: body, pitch, x: 28.5 },
  },
  gaps: {
    "*": [13.2, 12.4],
    ">contact": [16, 15],
    ">summary": [14.8, 14],
    // The reference uses 21 and 33.5 points between sections. This is the even value that stays closest to both.
    ">heading": [28.2, 21],
    "summary>heading": [21.4, 21],
    "heading>org": [16.2, 15.8],
    "heading>*": [15.8, 15.2],
    ">org": [28.2, 21],
    ">role": [13.1, 13.1],
    "org>role": [11.7, 11.1],
    "org>bullet": [13.4, 13.1],
    "role>bullet": [13.4, 13.1],
    ">bullet": [13.4, 13.1],
    ">item": [13.4, 13.1],
    ">label": [13.4, 13.1],
  },
};

const twoPitch = 10.93;
const twoPage: TemplateSpec = {
  pages: 2,
  left: 36,
  right: 561,
  dateRight: 561,
  firstBaseline: 43.3,
  nextBaseline: 40.6,
  lastBaseline: 813.6,
  // The reference has 9 pt. The product rule is 9.5 pt or more, so the text is a little larger here.
  body: [body],
  rule: { below: 3.2, width: 1, color: "#000000" },
  linkColor: "#1155cc",
  dotSize: 9,
  dot: "●",
  blocks: {
    name: { size: 16, pitch: 18.4, x: 36, align: "center" },
    contact: { size: 10, pitch: 11.5, x: 36, align: "center" },
    summary: { size: body, pitch: twoPitch, x: 36, align: "justify" },
    heading: { size: 11, pitch: 12.65, x: 36 },
    org: { size: 10, pitch: 11.5, x: 36.5 },
    role: { size: 10, pitch: 11.5, x: 48.6 },
    bullet: { size: body, pitch: twoPitch, x: 62.8, dot: 48.5, align: "justify" },
    item: { size: body, pitch: 11.9, x: 55.7, dot: 41.4 },
    text: { size: body, pitch: twoPitch, x: 36.8 },
    label: { size: body, pitch: twoPitch, x: 36.5 },
  },
  gaps: {
    "*": [13.4, 11],
    ">contact": [15.1, 15.1],
    ">summary": [20.5, 20.5],
    ">heading": [30.5, 21.4],
    "summary>heading": [21.5, 21.4],
    "heading>org": [16.6, 16.5],
    "heading>*": [15.8, 15.7],
    ">org": [16.3, 14.3],
    ">role": [14.3, 14.3],
    "org>role": [11.5, 11.5],
    "org>bullet": [11, 11],
    "role>bullet": [11, 11],
    ">bullet": [twoPitch, twoPitch],
    ">item": [11.9, twoPitch],
    "text>text": [13.4, 13.4],
    ">label": [15.4, 13.4],
  },
};

const standard: TemplateSpec = {
  pages: null,
  left: 54,
  right: 541.3,
  dateRight: 541.3,
  firstBaseline: 66,
  nextBaseline: 60,
  lastBaseline: 790,
  body: [10],
  rule: { below: 4.5, width: 0.75, color: "#172B4D" },
  linkColor: "#111111",
  dotSize: 10,
  dot: "•",
  blocks: {
    name: { size: 18, pitch: 22, x: 54 },
    contact: { size: 10, pitch: 13.5, x: 54 },
    summary: { size: 10, pitch: 13.5, x: 54 },
    heading: { size: 12, pitch: 16, x: 54 },
    org: { size: 10, pitch: 13.5, x: 54 },
    role: { size: 10, pitch: 13.5, x: 54 },
    bullet: { size: 10, pitch: 13.5, x: 66, dot: 57 },
    item: { size: 10, pitch: 13.5, x: 66, dot: 57 },
    text: { size: 10, pitch: 13.5, x: 54 },
    label: { size: 10, pitch: 13.5, x: 54 },
  },
  gaps: {
    "*": [15, 15],
    ">contact": [18, 18],
    ">summary": [21, 21],
    ">heading": [28, 28],
    "heading>*": [22, 22],
    ">org": [18.5, 18.5],
    "org>role": [13.5, 13.5],
  },
};

export const TEMPLATES: Record<CvTemplate, TemplateSpec> = { standard, one_page: onePage, two_page: twoPage };
