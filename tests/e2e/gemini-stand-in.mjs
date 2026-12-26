// Answers like the Gemini API, with fixed text built from the request. Lets the browser tests run the real
// adapter without a key. Half of each answer breaks a rule on purpose, to prove the app throws it away.
import { createServer } from "node:http";

const port = Number(process.argv[2]);

function answer(prompt) {
  const data = JSON.parse(prompt.slice(prompt.indexOf("DATA (JSON):\n") + 13));
  if (prompt.startsWith("Extract what the job post asks for")) {
    const quote = data.job.description.split("\n").find((l) => l.includes("Excel")) ?? data.job.description.slice(0, 40);
    const factId = data.facts[0]?.id ?? null;
    return {
      requirements: { skills: [{ text: "Excel", quote }, { text: "Invented", quote: "Words the post never said" }], languages: [], degree: null, graduation: null, minYears: null, workAuthorization: null, sponsorship: null },
      dimensions: [
        { key: "analytical", score: 81, evidence: [{ factId, factText: "from the fact", jobQuote: quote }], gaps: [] },
        { key: "leadership", score: 99, evidence: [{ factId, factText: "x", jobQuote: "Words the post never said" }], gaps: [] },
      ],
    };
  }
  if (prompt.startsWith("Suggest clearer wording")) {
    const [bullet] = data.bullets;
    return { edits: [{ bulletId: bullet.id, text: `${bullet.text} for 999 clients`, factIds: bullet.factIds, reason: "Adds an invented number" }] };
  }
  if (prompt.startsWith("Score the candidate")) {
    const turn = data.transcript.find((t) => t.role === "candidate");
    return {
      overall: 3,
      summary: "Stand-in feedback for a test.",
      scores: data.criteria.slice(0, 2).map((c, i) => ({ criterion: c.name, score: 3, comment: "Stand-in comment.", turn: turn.position, quote: i ? "words never said" : turn.content.slice(0, 30), nextStep: "Stand-in step." })),
    };
  }
  return {};
}

createServer((req, res) => {
  let raw = "";
  req.on("data", (c) => (raw += c));
  req.on("end", () => {
    res.setHeader("content-type", "application/json");
    if (req.method !== "POST") return res.end("{}");
    const text = JSON.stringify(answer(JSON.parse(raw).contents[0].parts[0].text));
    res.end(JSON.stringify({ candidates: [{ content: { role: "model", parts: [{ text }] }, finishReason: "STOP" }] }));
  });
}).listen(port, "127.0.0.1");
