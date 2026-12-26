import "server-only";
import type { AssessmentSet } from "@/lib/assessments/types";

/*
 * Original practice questions by MasterPrep. All passages are made up.
 * Changing a question needs a new set id: saved attempts refer to question and option ids.
 */
const LIBRARIES =
  "A city tested later closing hours at six of its 40 libraries for three months. Visits to those six libraries rose by 18% compared with the same months a year earlier. Visits to the other libraries were not counted during the test. Staff costs at the six libraries rose by a tenth, and a one-off grant that ends this year paid for the increase.";
const LOYALTY =
  "A café chain offered its members an app in March as a replacement for paper loyalty cards. By June, seven in ten members had moved to the app. Members who use the app now visit more often than members who kept the paper card. The members who moved to the app were already the most frequent visitors before the change.";
const verdicts = [
  { id: "a", text: "True" },
  { id: "b", text: "False" },
  { id: "c", text: "Cannot say from the passage" },
];

export const verbalLogical: AssessmentSet = {
  id: "verbal-logical-1",
  name: "Verbal and logical reasoning",
  description: "Decide what a text or a set of rules really tells you, and what it does not.",
  tables: {},
  questions: [
    {
      id: "awards",
      prompt: "No project that went over budget won an award. Every project led by Dewi won an award. Which statement must be true?",
      options: [
        { id: "a", text: "Every project that stayed within budget won an award." },
        { id: "b", text: "Dewi led every project that won an award." },
        { id: "c", text: "No project led by Dewi went over budget." },
        { id: "d", text: "At least one project led by Dewi went over budget." },
      ],
      answer: "c",
      explanation: "All of Dewi's projects won awards, and nothing that went over budget won one, so none of hers went over budget. Staying within budget may not be enough to win, so the first statement does not follow. Other people may also have led projects that won.",
      seconds: 60,
    },
    {
      id: "launch",
      prompt: "If the supplier is late, the launch is moved. The launch was not moved. What can you conclude?",
      options: [
        { id: "a", text: "The supplier was not late." },
        { id: "b", text: "The supplier was late, but the team made up the time." },
        { id: "c", text: "The launch is never moved." },
        { id: "d", text: "Nothing can be concluded about the supplier." },
      ],
      answer: "a",
      explanation: "A late supplier always moves the launch. The launch did not move, so the supplier cannot have been late. The rule leaves no room for making up the time.",
      seconds: 45,
    },
    {
      id: "schedule",
      prompt:
        "Ana, Budi, Citra, Dimas and Eka each present on a different day from Monday to Friday. Citra presents on Wednesday. Budi presents on the day right after Ana. Eka presents before Ana. Dimas does not present on Monday. Who presents on Tuesday?",
      options: [
        { id: "a", text: "Ana" },
        { id: "b", text: "Budi" },
        { id: "c", text: "Eka" },
        { id: "d", text: "Dimas" },
      ],
      answer: "d",
      explanation: "Wednesday is taken, so Ana and Budi are on Monday and Tuesday or on Thursday and Friday. Eka comes before Ana, so it must be Thursday and Friday. That leaves Monday and Tuesday for Eka and Dimas, and Dimas is not on Monday. So Dimas presents on Tuesday.",
      seconds: 90,
    },
    {
      id: "series",
      prompt: "Which number comes next: 3, 7, 15, 31, …?",
      options: [
        { id: "a", text: "47" },
        { id: "b", text: "63" },
        { id: "c", text: "62" },
        { id: "d", text: "55" },
      ],
      answer: "b",
      explanation: "Each number is twice the one before, plus one: 2 × 31 + 1 = 63. You can also look at the gaps of 4, 8 and 16. The next gap is 32, and 31 + 32 = 63.",
      seconds: 45,
    },
    {
      id: "libraries-all",
      passage: LIBRARIES,
      prompt: "During the test, visits to the city's 40 libraries rose by 18% in total.",
      options: verdicts,
      answer: "c",
      explanation: "The 18% is for six libraries only. Visits to the others were not counted, so the total could have risen by less, by more, or not at all.",
      seconds: 60,
    },
    {
      id: "libraries-cost",
      passage: LIBRARIES,
      prompt: "The city's regular library budget paid for the extra staff costs of the test.",
      options: verdicts,
      answer: "b",
      explanation: "The passage says that a one-off grant paid for the increase, so the statement contradicts it.",
      seconds: 45,
    },
    {
      id: "loyalty-majority",
      passage: LOYALTY,
      prompt: "By June, more than half of the members had moved to the app.",
      options: verdicts,
      answer: "a",
      explanation: "Seven in ten members had moved, which is 70% and so more than half.",
      seconds: 45,
    },
    {
      id: "loyalty-cause",
      passage: LOYALTY,
      prompt: "Which conclusion does the passage support best?",
      options: [
        { id: "a", text: "The app made members visit more often." },
        { id: "b", text: "The difference in visits may not be caused by the app." },
        { id: "c", text: "Most customers of the chain are members." },
        { id: "d", text: "Members with a paper card will stop visiting." },
      ],
      answer: "b",
      explanation: "The members who moved to the app visited most often before it existed. So the difference may only show who chose the app. The passage says nothing about customers who are not members, or about what paper card users will do.",
      seconds: 60,
    },
  ],
};
