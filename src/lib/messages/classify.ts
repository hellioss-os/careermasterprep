import { ACTIVE_STAGES, isClosed, type Stage } from "@/lib/domain/stages";

export type StageSuggestion = { stage: Stage; quote: string; confidence: "high" | "low" };

const MAX_QUOTE = 300;
/** A signal further down than this is more likely a footer or general information. */
const OPENING = 1500;

/** Phrases are written with single spaces, which match any run of white space, and ' which also matches a curly quote. */
const phrases = (...list: string[]) => list.map((p) => new RegExp(`\\b(?:${p.replaceAll(" ", "\\s+").replaceAll("'", "['’]")})`, "gi"));

const few = "(?:[\\w-]+ ){0,3}";
const cannot = "(?:unable to|not (?:be )?able to|cannot|can't|will not(?: be)?|won't(?: be)?)";
/** "Unable to proceed until you upload your transcript" asks for something. It does not reject. */
const notUntil = "(?![^.!?]{0,80}?\\b(?:until|unless|without|before|sebelum|sampai|hingga|tanpa|kecuali)\\b)";
const you = "(?:anda|saudara|saudari|kamu|kakak)";

/** Checked in this order. A rejection letter often also thanks the person for an assessment or interview. */
const SIGNALS: { stage: Stage; patterns: RegExp[] }[] = [
  {
    stage: "rejected",
    patterns: phrases(
      "(?:mov(?:e|ing) forward|mov(?:e|ing) ahead|proceed(?:ing)?|continu(?:e|ing)|progress(?:ing)?) with (?:other|another) (?:candidate|applicant)s?",
      "not (?:been )?(?:selected|shortlisted)(?! (?:an?|any|the|your)\\b)",
      "(?:not been|not) successful\\b",
      "application (?:has been|was|is) (?:unsuccessful|rejected|declined)\\b",
      "(?:did not|didn't|have not) pass(?:ed)?\\b(?! (?:on|along)\\b)",
      `${cannot} (?:proceed|progress|continue|move forward|mov(?:e|ing) you|advanc(?:e|ing))\\w*${notUntil}`,
      `${cannot} tak(?:e|ing) (?:your application|you) (?:any )?(?:further|forward)`,
      `${cannot} invit(?:e|ing) you (?:to|for) ${few}interview`,
      `${cannot} offer(?:ing)? you (?:an?|the|this) ${few}(?:position|role|job|place|internship|interview)`,
      `not (?:be )?(?:progressing|proceeding|advancing|moving forward)\\b${notUntil}`,
      `decided not to (?:continue|proceed|progress|move forward|pursue|take)\\b${notUntil}`,
      "regret to inform",
      "(?:position|role|vacancy) (?:has|have) (?:already |now |since )?been filled",
      `(?:belum|tidak) (?:dapat|bisa) (?:melanjutkan|meloloskan)${notUntil}`,
      "(?:tidak|belum) (?:lolos|terpilih|berhasil lolos)\\b",
      "posisi (?:tersebut |ini )?(?:telah|sudah) terisi",
    ),
  },
  {
    stage: "offer",
    patterns: phrases(
      "(?:pleased|delighted|happy|excited|thrilled|like) to offer you\\b(?![^.!?]{0,60}?\\b(?:interview|assessment|call|slot|(?:opportunity|chance) to (?!join|work))\\b)(?=[^.!?]{0,80}?\\b(?:position|role|job|place|placement|internship|contract|employment|opportunity to (?:join|work)|analyst|associate|consultant|intern|trainee)\\b)",
      "extend(?:ing)? (?:you )?(?:an?|our|the|this) (?:formal |official |job )?offer\\b",
      "offer(?:ing)? letter\\b",
      "letter of offer\\b",
      "surat penawaran kerja\\b",
      `menawarkan (?:kepada )?${you} posisi\\b`,
    ),
  },
  {
    stage: "assessment",
    patterns: phrases(
      "online assessments?\\b",
      `complete (?:your|the|an?|this|our) ${few}assessment\\b`,
      "coding challenge\\b",
      "hackerrank\\b",
      "codility\\b",
      "aptitude tests?\\b",
      "(?:numerical|verbal|logical) reasoning\\b",
      "numerical test\\b",
      "psychometric tests?\\b",
      "online (?:case(?! interview)|test)\\b",
      "psikotest?\\b",
      "(?:tes|asesmen) (?:online|daring)\\b",
    ),
  },
  {
    stage: "interview",
    patterns: phrases(
      `schedul(?:e|ing) (?:an?|your|the) ${few}(?:call|interview)\\b`,
      "phone screen(?:ing)?\\b",
      "technical interview\\b",
      "case interview\\b",
      "(?:next|final) round\\b",
      "on-?site (?:interview|round|visit)\\b",
      `(?:invite you|invited|inviting you|invitation) (?:to|for) ${few}interview\\b`,
      `offer you (?:an?|the) ${few}interview\\b`,
      "interview invitation\\b",
      "like to interview you\\b",
      `undangan ${few}(?:wawancara|interview)\\b`,
      `mengundang ${you} ${few}(?:wawancara|interview)\\b`,
      `jadwal (?:wawancara|interview)\\b`,
    ),
  },
  {
    stage: "screening",
    patterns: phrases(
      "(?:is|are) (?:now |currently |still )?under (?:review|consideration)\\b",
      "(?:is|are) (?:now |currently |still )?being (?:reviewed|considered|screened)\\b",
      "(?:are|is|have started|has started|started) (?:now |currently |still )?(?:reviewing|screening|considering) (?:your|all|the) (?:application|cv|resume|profile)s?\\b",
      "(?:pre-?|initial |application )screening (?:stage|phase|process|round)\\b",
      `lamaran ${you} (?:sedang|masih|kini) (?:dalam |kami |di)?(?:proses |tahap )?(?:tinjau|ditinjau|seleksi|review|peninjauan|proses)\\b`,
      "sedang (?:kami )?(?:tinjau|meninjau|mereview|menyeleksi)\\b",
      "tahap (?:seleksi administrasi|penyaringan|screening)\\b",
    ),
  },
  {
    stage: "submitted",
    patterns: phrases(
      "received your application\\b",
      "your application (?:has been|was) (?:successfully )?(?:received|submitted)\\b",
      "(?:thank you|thanks) for (?:applying|your application)\\b",
      `lamaran ${you} (?:telah|sudah) (?:kami )?(?:di)?terima\\b`,
      "terima kasih (?:telah|sudah) melamar\\b",
      "terima kasih atas lamaran\\b",
    ),
  },
];

/** The words just before a phrase that turn it into something finished: "after your online assessment". */
const FINISHED = /\b(?:completing|completed|finishing|finished|following|after|passing|passed|taking|attending|attended|joining|results? (?:of|from|for)|thank you for|thanks for|setelah|(?:telah|sudah|kasih) (?:menyelesaikan|mengikuti))\s+(?:[\w-]+\s+){0,3}$/i;
const STILL_TO_DO = /\b(?:not|not yet|yet to|belum)\s+(?:yet\s+)?(?:been\s+)?(?:complete|completed|started|taken|menyelesaikan|mengikuti)\s+(?:[\w-]+\s+){0,3}$/i;
const NEGATED = /(?:\b(?:not|never|no|cannot|without|unable|tidak|belum|bukan)\b|n['’]t\b)[^.,;:]{0,40}$/i;
const CONDITIONAL = /\b(?:if|should you|once|whether|unless|in case|might|could be|jika|apabila|bila|kalau|mungkin|setelah)\b/i;
/** Lower case only, so the month is not a condition. */
const MAY = /\bmay\b/;
const ABOUT_OTHERS = /\b(?:candidates|applicants|any|kandidat|pelamar)\b/i;
const OFF_TOPIC = /\b(?:reschedul\w+|postpon\w+|(?:be|been) moved|new (?:date|time)|tips|guide|workshop|webinar|newsletter)\b/i;

const position = (stage: Stage) => (ACTIVE_STAGES as readonly Stage[]).indexOf(stage);

/** Only forward along the active stages, or to rejected. Closing an application any other way is the person's call. */
export function canSuggest(current: Stage, to: Stage) {
  if (isClosed(current)) return false;
  return to === "rejected" || position(to) > position(current);
}

/** Blanks out earlier messages under a reply. Same length, so positions still point into the original. */
function withoutQuotedReplies(text: string) {
  const blank = (part: string) => part.replace(/[^\n]/g, " ").replace(/ /g, "\n");
  return text
    .replace(/^[ \t]*>.*$/gm, blank)
    .replace(/^(?:On\b.{0,200}\bwrote:|Pada\b.{0,200}\bmenulis:|-{2,}\s*Original Message\s*-{2,})[\s\S]*/im, blank);
}

type Span = { from: number; to: number };

/** Every sentence of the text, found in one pass. A blank line also ends a sentence. */
function sentencesOf(text: string): Span[] {
  const spans: Span[] = [];
  const space = (i: number) => i < text.length && /\s/.test(text[i]!);
  let from = 0;
  let i = 0;
  const close = (to: number, next: number) => {
    while (space(next)) next++;
    spans.push({ from, to });
    from = i = next;
  };
  while (i < text.length) {
    const c = text[i]!;
    if ((c === "." || c === "!" || c === "?") && (i + 1 === text.length || space(i + 1))) close(i + 1, i + 1);
    else if (c === "\n") {
      let next = i + 1;
      while (space(next) && text[next] !== "\n") next++;
      if (text[next] === "\n") close(i, next);
      else i = next;
    } else i++;
  }
  spans.push({ from, to: text.length });
  return spans;
}

/** From the start of the sentence a match begins in to the end of the one it ends in. */
function sentenceAround(sentences: Span[], start: number, end: number): Span {
  const first = sentences.findLast((s) => s.from <= start)!;
  const last = sentences.find((s) => s.to >= end) ?? sentences.at(-1)!;
  return { from: first.from, to: last.to };
}

/** Words that change the meaning stand close by. Looking further back in one endless sentence only costs time. */
const NEARBY = 400;

function quoteFrom(text: string, start: number, end: number, sentence: { from: number; to: number }) {
  let { from, to } = sentence;
  if (to - from > MAX_QUOTE) {
    const room = Math.max(0, Math.floor((MAX_QUOTE - (end - start)) / 2));
    // Cut at spaces so the quote never starts or ends inside a word.
    if (start - from > room) from = start - room + Math.max(0, text.slice(start - room, start).search(/\s/));
    if (to - end > room) to = end + Math.max(0, text.slice(end, end + room).search(/\s\S*$/));
  }
  return text.slice(from, to).trim().slice(0, MAX_QUOTE);
}

function findIn(original: string, patterns: RegExp[], stage: Stage, inherited: boolean): Omit<StageSuggestion, "stage"> | null {
  const text = withoutQuotedReplies(original);
  const sentences = sentencesOf(text);
  let weak: Omit<StageSuggestion, "stage"> | null = null;
  for (const pattern of patterns) {
    for (const match of text.matchAll(pattern)) {
      const start = match.index;
      const end = start + match[0].length;
      const sentence = sentenceAround(sentences, start, end);
      const before = text.slice(Math.max(sentence.from, start - NEARBY), start);
      const whole = text.slice(Math.max(sentence.from, start - NEARBY), Math.min(sentence.to, end + NEARBY));
      const stillToDo = stage === "assessment" && STILL_TO_DO.test(before);
      if (stage !== "rejected" && !stillToDo) {
        if (NEGATED.test(before)) continue;
        if ((stage === "assessment" || stage === "interview" || stage === "screening") && FINISHED.test(before)) continue;
      }
      const unsure =
        inherited ||
        stillToDo ||
        start > OPENING ||
        CONDITIONAL.test(before) ||
        MAY.test(before) ||
        OFF_TOPIC.test(whole) ||
        (stage !== "rejected" && ABOUT_OTHERS.test(before));
      const quote = quoteFrom(original, start, end, sentence);
      if (!unsure) return { quote, confidence: "high" };
      weak ??= { quote, confidence: "low" };
    }
  }
  return weak;
}

/**
 * Suggests the stage a recruiter message points to, from fixed phrases. No AI. The person decides.
 * A clear signal wins over an unsure one. If the only clear signal is old news, there is no suggestion.
 */
export function classifyMessage(message: { subject: string; body: string }, current: Stage): StageSuggestion | null {
  if (isClosed(current)) return null;
  const inherited = /^\s*(?:re|fwd?|bls)\s*:/i.test(message.subject);
  const found = SIGNALS.flatMap(({ stage, patterns }) => {
    const inSubject = findIn(message.subject, patterns, stage, inherited);
    const inBody = findIn(message.body, patterns, stage, false);
    const best = inBody?.confidence === "high" ? inBody : inSubject?.confidence === "high" ? inSubject : (inBody ?? inSubject);
    return best ? [{ stage, ...best }] : [];
  });
  const clear = found.filter((f) => f.confidence === "high");
  return (clear.length ? clear : found).find((f) => canSuggest(current, f.stage)) ?? null;
}
