import "server-only";
import type { AssessmentSet } from "@/lib/assessments/types";

/*
 * Original practice questions by MasterPrep. All companies and figures are made up.
 * tests/unit/assessments-content.test.ts works out every answer from the tables.
 * Changing a question needs a new set id: saved attempts refer to question and option ids.
 */
export const numerical: AssessmentSet = {
  id: "numerical-1",
  name: "Numerical reasoning",
  description: "Read tables, and work out shares, margins and changes in percent.",
  tables: {
    tea: {
      title: "Quarterly sales of a bottled tea maker, Rp billion",
      columns: ["Region", "Q1", "Q2", "Q3", "Q4"],
      rows: [
        { label: "Java", values: [120, 132, 126, 150] },
        { label: "Sumatra", values: [80, 84, 90, 96] },
        { label: "Bali", values: [40, 36, 48, 54] },
      ],
    },
    shop: {
      title: "One month at an office supplies shop, SGD",
      columns: ["Product", "Units sold", "Price", "Cost"],
      rows: [
        { label: "Notebook", values: [1200, 4.5, 2.7] },
        { label: "Pen set", values: [800, 6, 4.2] },
        { label: "Desk lamp", values: [150, 32, 24] },
      ],
    },
    hiring: {
      title: "Graduate hiring at a retail group, number of people",
      columns: ["Step", "2024", "2025"],
      rows: [
        { label: "Applied", values: [2400, 3000] },
        { label: "Passed the test", values: [600, 660] },
        { label: "Interviewed", values: [240, 300] },
        { label: "Received an offer", values: [48, 54] },
      ],
    },
    lines: {
      title: "Packing lines",
      columns: ["Line", "Packs per hour"],
      rows: [
        { label: "Line A", values: [450] },
        { label: "Line B", values: [300] },
      ],
    },
  },
  questions: [
    {
      id: "tea-growth",
      table: "tea",
      prompt: "By what percentage did total sales grow from Q1 to Q4?",
      options: [
        { id: "a", text: "20%", value: 20 },
        { id: "b", text: "25%", value: 25 },
        { id: "c", text: "35%", value: 35 },
        { id: "d", text: "60%", value: 60 },
      ],
      answer: "b",
      explanation: "Total sales were 120 + 80 + 40 = 240 in Q1 and 150 + 96 + 54 = 300 in Q4. The growth is 60 on a base of 240, which is 25%. Dividing by 300 instead gives 20%, and Bali alone grew by 35%.",
      seconds: 75,
    },
    {
      id: "tea-share",
      table: "tea",
      prompt: "What share of total Q4 sales came from Java?",
      options: [
        { id: "a", text: "40%", value: 40 },
        { id: "b", text: "45%", value: 45 },
        { id: "c", text: "50%", value: 50 },
        { id: "d", text: "56%", value: 56 },
      ],
      answer: "c",
      explanation: "Total Q4 sales were 150 + 96 + 54 = 300. Java sold 150, and 150 out of 300 is 50%.",
      seconds: 60,
    },
    {
      id: "tea-average",
      table: "tea",
      prompt: "What were the average quarterly sales in Sumatra, in Rp billion?",
      options: [
        { id: "a", text: "87.5", value: 87.5 },
        { id: "b", text: "88.0", value: 88 },
        { id: "c", text: "90.0", value: 90 },
        { id: "d", text: "85.5", value: 85.5 },
      ],
      answer: "a",
      explanation: "Add the four quarters: 80 + 84 + 90 + 96 = 350. Divide by 4 to get 87.5. The value halfway between the first and the last quarter is 88, which is close but not the average.",
      seconds: 60,
    },
    {
      id: "shop-profit",
      table: "shop",
      prompt: "What was the total gross profit for the month, before other costs?",
      options: [
        { id: "a", text: "SGD 3,600", value: 3600 },
        { id: "b", text: "SGD 4,200", value: 4200 },
        { id: "c", text: "SGD 10,200", value: 10200 },
        { id: "d", text: "SGD 4,800", value: 4800 },
      ],
      answer: "d",
      explanation: "Profit per unit is 1.80 for a notebook, 1.80 for a pen set and 8.00 for a lamp. So 1,200 × 1.80 = 2,160, 800 × 1.80 = 1,440 and 150 × 8 = 1,200. Together that is SGD 4,800. SGD 3,600 leaves out the lamps, and SGD 10,200 is the total cost.",
      seconds: 90,
    },
    {
      id: "shop-margin",
      table: "shop",
      prompt: "What was the gross profit as a percentage of total sales?",
      options: [
        { id: "a", text: "28%", value: 28 },
        { id: "b", text: "32%", value: 32 },
        { id: "c", text: "40%", value: 40 },
        { id: "d", text: "47%", value: 47 },
      ],
      answer: "b",
      explanation: "Sales were 5,400 + 4,800 + 4,800 = SGD 15,000 and gross profit was SGD 4,800. 4,800 out of 15,000 is 32%. Dividing by the cost of 10,200 instead gives 47%, and 40% is the margin on notebooks only.",
      seconds: 90,
    },
    {
      id: "hiring-pass-rate",
      table: "hiring",
      prompt: "How did the share of applicants who passed the test change from 2024 to 2025?",
      options: [
        { id: "a", text: "It rose by 10 percentage points", value: 10 },
        { id: "b", text: "It rose by 3 percentage points", value: 3 },
        { id: "c", text: "It fell by 3 percentage points", value: -3 },
        { id: "d", text: "It fell by 12 percentage points", value: -12 },
      ],
      answer: "c",
      explanation: "In 2024, 600 of 2,400 passed, which is 25%. In 2025, 660 of 3,000 passed, which is 22%. The rate fell by 3 percentage points, even though 10% more people passed. A fall of 12% is the relative change, not the change in percentage points.",
      seconds: 75,
    },
    {
      id: "hiring-offer-rate",
      table: "hiring",
      prompt: "In 2025, how many people received an offer for every 100 who were interviewed?",
      options: [
        { id: "a", text: "18", value: 18 },
        { id: "b", text: "20", value: 20 },
        { id: "c", text: "22", value: 22 },
        { id: "d", text: "8", value: 8 },
      ],
      answer: "a",
      explanation: "54 offers from 300 interviews is 54 ÷ 300 = 0.18, so 18 for every 100. The answer for 2024 is 20, and 8 compares offers with the people who passed the test.",
      seconds: 60,
    },
    {
      id: "lines-time",
      table: "lines",
      prompt: "An order needs 6,000 packs. Both lines run together for 4 hours. Then line A stops and line B finishes alone. How many hours does the order take in total?",
      options: [
        { id: "a", text: "8 hours", value: 8 },
        { id: "b", text: "10 hours", value: 10 },
        { id: "c", text: "12 hours", value: 12 },
        { id: "d", text: "14 hours", value: 14 },
      ],
      answer: "d",
      explanation: "Together the lines pack 750 an hour, so 4 hours give 3,000 packs. The other 3,000 take line B 3,000 ÷ 300 = 10 hours. The total is 4 + 10 = 14 hours. 8 hours would be right if both lines ran to the end.",
      seconds: 90,
    },
  ],
};
