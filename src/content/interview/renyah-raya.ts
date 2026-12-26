import "server-only";
import type { Script } from "@/lib/interview/script";

/*
 * An original case written for MasterPrep. The company, its market and every figure are invented.
 * It is not taken from, or based on, any consulting firm's case.
 *
 * INPUTS are the raw figures. Everything shown to the candidate is worked out from them, and
 * tests/unit/interview-case-numbers.test.ts recomputes each total, margin and answer.
 * Changing a figure or the order of the steps needs a new script id: saved sessions refer to both.
 */
export const INPUTS = {
  /** Rp a pack, all channels, both years. */
  listPrice: 5_000,
  /** Million packs, 2024 then 2025. */
  packs: { traditional: [60, 52], minimarkets: [25, 42], online: [5, 6] },
  /** Share of gross sales. */
  tradeSpend: { traditional: [0.1, 0.1], minimarkets: [0.2, 0.3], online: [0.1, 0.1] },
  /** Rp a pack for ingredients and packaging. */
  makeCost: [2_400, 2_500],
  /** Rp a pack, both years. */
  delivery: { traditional: 500, minimarkets: 300, online: 900 },
  /** Rp billion. */
  fixedCost: [80.5, 84],
  /** Shelf fees and rebates in minimarkets, as a share of gross sales, both years. */
  minimarketFixedTerms: 0.14,
  /** 2025, minimarkets: Rp billion spent and million extra packs sold. */
  promotions: { priceCuts: [19.8, 6], multiBuy: [8.7, 5], displays: [5.1, 5] },
  /** Rp billion. */
  targetProfit: 50,
  /** Rp a pack, the list price rise in the model answer. */
  priceRise: 100,
} as const;

const anyOf = (...words: string[]) => [new RegExp(`\\b(${words.join("|")})\\b`, "i")];

export const renyahRaya: Script = {
  id: "renyah-raya-1",
  kind: "case",
  name: "Profitability case: a snack maker in Java",
  title: "Renyah Raya sells more crisps than ever but earns less",
  minutes: 30,
  provenance: "An original fictional case by MasterPrep. The company, the market and all figures are made up, and it does not come from any consulting firm.",
  intro:
    "Thank you for joining me. Our client is Renyah Raya, a mid-size snack maker in Central Java. It sells cassava and tempeh crisps. Sales grew last year, but profit fell sharply. The owner wants to know why, and what to do about it.",
  steps: [
    {
      id: "opening",
      label: "Opening",
      goal: "See whether the candidate clarifies the goal and the business before answering.",
      prompt: "Before you set out an approach, what would you like to ask me?",
      questionsOnly: true,
      checks: [
        {
          id: "asked-goal",
          label: "what the owner wants to achieve",
          any: anyOf("goals?", "targets?", "objectives?", "aims?", "success", "time ?frame", "timeline", "by when", "how much profit", "expect\\w*"),
          advice: "Ask for the target and the deadline first. Without them you cannot say whether an idea is big enough.",
        },
        {
          id: "asked-business",
          label: "how the business works",
          any: anyOf("products?", "channels?", "customers?", "sells?", "sold", "where", "markets?", "competit\\w+", "business model", "price", "pricing"),
          advice: "Ask one question about how the company makes money, such as what it sells and through which channels.",
        },
      ],
      maxFollowUps: 1,
      hints: ["A good opening checks two things: what the owner wants to achieve and by when, and how the company sells its products."],
      passed: "Good.",
      movedOn: "Let us move on.",
    },
    {
      id: "structure",
      label: "Structure",
      goal: "Hear a clear set of drivers that could explain the fall in profit.",
      prompt: "How would you break this problem down? Give me the main areas you would look at, and where you would start.",
      checks: [
        {
          id: "revenue",
          label: "price and volume",
          any: anyOf("revenues?", "sales", "prices?", "pricing", "volumes?", "top[- ]line"),
          followUp: "What would you look at on the revenue side?",
          advice: "Split revenue into price and volume, so you can say which one moved.",
        },
        {
          id: "costs",
          label: "costs",
          any: anyOf("costs?", "expenses?", "cogs", "overheads?", "ingredients?", "raw materials?"),
          followUp: "That leaves one half of profit open. What about costs?",
          advice: "Cover the cost side too, split into costs that rise with each pack and costs that do not.",
        },
        {
          id: "mix",
          label: "channel or product mix",
          any: anyOf("channels?", "mix", "customers?", "retailers?", "minimarkets?", "modern trade", "segments?", "products?", "regions?"),
          followUp: "Is every sale worth the same to the company? How would you check?",
          advice: "Add mix: sales can grow in a channel or product that earns less on each pack.",
        },
        {
          id: "net-price",
          label: "discounts and trade spend",
          any: anyOf("discount\\w*", "trade (spend\\w*|terms|promotions?)", "promotions?", "promos?", "rebates?", "net (price|sales|revenue)", "listing fees?", "shelf fees?"),
          followUp: "What could sit between the list price and what the company really receives?",
          advice: "Separate the list price from what the company keeps after discounts and promotions.",
        },
        {
          id: "market",
          label: "the market and competitors",
          any: anyOf("markets?", "competit\\w+", "rivals?", "demand", "industry", "consumers?", "external"),
          followUp: "Is there anything outside the company you would check?",
          advice: "Check whether rivals or the market changed, to tell a company problem from an industry one.",
        },
      ],
      enough: 3,
      maxFollowUps: 2,
      hints: ["Start from the profit formula: what comes in for each pack, how many packs, and what goes out.", "Then ask whether all sales are equal. The company sells through more than one channel."],
      passed: "That gives us enough to work with.",
      movedOn: "Let us work with that and look at the numbers.",
    },
    {
      id: "first-exhibit",
      label: "First exhibit",
      goal: "Read the profit statement, spot that trade spend moved most, and ask for a split by channel.",
      prompt: "Here is the profit statement for the last two years. What stands out to you, and what would you want to split further?",
      exhibitId: "profit-statement",
      checks: [
        {
          id: "profit-fell",
          label: "that profit fell while sales grew",
          any: [
            /\b(profits?|margins?)\b[^.\n]*\b(f[ae]ll\w*|down|drop\w*|declin\w*|lower|decreas\w*|halv\w*|shr[aiu]nk|squeezed?|from|lost)\b/i,
            /\b(f[ae]ll\w*|drop\w*|declin\w*|lower|decreas\w*|down|lost)\b[^.\n]*\b(profits?|margins?)\b/i,
          ],
          followUp: "Start with the headline. What happened to profit, and how does that compare with sales?",
          advice: "Open with the headline and the size of the change, such as profit falling from Rp 54 billion to Rp 30 billion.",
        },
        {
          id: "trade-spend",
          label: "that trade spend grew fastest",
          any: anyOf("trade[- ]spend\\w*", "discounts?", "promotions?", "gap between gross and net"),
          followUp: "Compare how fast each line grew with how fast sales grew. Which line stands out?",
          advice: "Compare the growth of each line with the growth in sales. The line that grows much faster is where to look.",
        },
        {
          id: "asked-split",
          label: "a split by channel",
          any: anyOf("channels?", "minimarkets?", "modern trade", "by (customer|retailer|outlet)s?", "per (customer|retailer|outlet)", "types? of (shop|store|customer|retailer)s?"),
          followUp: "Trade spend goes to the shops that sell the crisps. What split of the data would you ask for next?",
          advice: "Say which split you want and why. Here, trade spend differs by type of shop, so channel is the useful one.",
        },
      ],
      maxFollowUps: 2,
      hints: ["Work out the growth of each line in percent. Packs grew by about 11%.", "Trade spend is money given to shops. Think about whether every type of shop gets the same deal."],
      passed: "I agree. A split by channel is the right next step.",
      movedOn: "Trade spend grew far faster than sales, so let us split the numbers by channel.",
    },
    {
      id: "analysis",
      label: "Analysis",
      goal: "Name the channel that explains the fall and work out the cost of its higher trade spend.",
      prompt:
        "This is the split by channel. Which channel explains most of the fall in profit? And please work this out: if trade spend in that channel had stayed at its 2024 rate, how much more would the company have earned in 2025?",
      exhibitId: "channel-split",
      checks: [
        {
          id: "minimarkets",
          label: "minimarkets as the cause",
          any: anyOf("mini[- ]?markets?", "modern trade", "convenience stores?"),
          followUp: "Before the calculation, which channel do you think it is, and why?",
          advice: "Name the channel first, then show the number that proves it.",
        },
        {
          id: "trade-spend-cost",
          label: "the cost of the higher trade spend",
          target: { value: 21e9, kind: "amount", bareScale: 1e9 },
          followUp: "What is that in rupiah? Talk me through the calculation.",
          wrong: "I get a different figure. Check three things: the packs sold in 2025, the list price, and the change in the trade spend rate.",
          advice: "Write the formula before the numbers: packs sold, times list price, times the change in rate. Then check the size of the answer.",
        },
      ],
      maxFollowUps: 2,
      hints: ["The trade spend rate is a share of gross sales. Look for the channel where the rate changed.", "Gross sales in a channel are packs times the list price of Rp 5,000. Multiply that by the change in the rate."],
      passed: "Yes, I get Rp 21 billion as well.",
      movedOn: "For the rest of the case, take it as minimarkets and Rp 21 billion: 42 million packs, times Rp 5,000, times 10 percentage points.",
    },
    {
      id: "second-exhibit",
      label: "Second exhibit",
      goal: "Work out which promotions pay for themselves.",
      prompt:
        "In minimarkets, shelf fees and rebates stayed at 14% of gross sales. Promotions made up the whole rise. This exhibit shows the three kinds of promotion they ran in 2025. Which ones are worth keeping? And by how much would yearly profit change if they stopped the weekly price cuts?",
      exhibitId: "promotions",
      checks: [
        {
          id: "price-cut-loss",
          label: "the profit gained by stopping weekly price cuts",
          target: { value: 10.8e9, kind: "amount", bareScale: 1e9 },
          followUp: "Put a number on the weekly price cuts. What do the extra packs earn, and what did the promotion cost?",
          wrong: "I get a different figure. Compare what was spent with what the extra packs earn, at Rp 1,500 a pack.",
          advice: "Set what a promotion costs against what its extra packs earn. The difference is the change in profit.",
        },
        {
          id: "displays",
          label: "that displays pay for themselves",
          any: anyOf("displays?"),
          followUp: "Does any of the three earn more than it costs?",
          advice: "Test every option, not only the worst one, so you can say what to keep as well as what to stop.",
        },
        {
          id: "multi-buy",
          label: "the multi-buy offer",
          any: anyOf("multi[- ]?buys?", "buy[- ]two", "two[- ]pack offer"),
          followUp: "And the multi-buy offer: does it pay back?",
          advice: "Go through all rows of an exhibit before you conclude. The multi-buy offer also loses a little.",
        },
      ],
      maxFollowUps: 2,
      hints: ["Each extra pack earns Rp 1,500 before the cost of the promotion. Multiply by the extra packs, then take away the spend.", "For displays: 5 million packs times Rp 1,500 is Rp 7.5 billion, against a cost of Rp 5.1 billion. Do the same for the other two."],
      passed: "That matches my numbers.",
      movedOn: "Take these results: stopping the weekly price cuts adds Rp 10.8 billion, stopping the multi-buy adds Rp 1.2 billion, and displays pay for themselves.",
    },
    {
      id: "recommendation",
      label: "Recommendation",
      goal: "Hear a clear recommendation with a number, a risk and next steps.",
      prompt: "The owner has just walked in and has one minute. What do you recommend, what are the risks, and what should happen next?",
      checks: [
        {
          id: "action",
          label: "a clear action on promotions",
          any: [
            /\b(stop\w*|end(ing)?|cut(ting)?|drop\w*|phas\w+ out|reduc\w+|remov\w+|renegotiat\w+|scal\w+ (back|down)|limit\w*|replac\w+|shift\w*|cancel\w*)\b[^.\n]*\b(promotions?|promos?|price cuts?|discounts?|trade spend\w*|multi[- ]?buys?|offers?)\b/i,
            /\b(promotions?|promos?|price cuts?|discounts?|trade spend\w*|multi[- ]?buys?)\b[^.\n]*\b(stop\w*|end(ed)?|cut|drop\w*|reduc\w+|remov\w+|renegotiat\w+|scaled? (back|down)|cancel\w*)\b/i,
          ],
          followUp: "What exactly should the owner do first?",
          advice: "Open with the action in one sentence: what to stop, what to keep and where.",
        },
        {
          id: "impact",
          label: "the size of the gain",
          test: statesAnAmount,
          followUp: "How much is that worth, and does it reach the goal?",
          advice: "Give the gain in rupiah and compare it with the goal of about Rp 50 billion.",
        },
        {
          id: "risk",
          label: "a risk",
          any: anyOf("risks?", "risky", "might", "may", "could lose", "react\\w*", "retaliat\\w*", "push back", "pushback", "downside", "however", "danger"),
          followUp: "What could go wrong?",
          advice: "Name the biggest risk and how you would limit it, such as minimarkets giving the shelf space to a rival.",
        },
        {
          id: "next-steps",
          label: "next steps",
          any: anyOf("next steps?", "pilot\\w*", "test\\w*", "trial", "first (week|month)", "within \\w+ (weeks?|months?)", "then", "start (by|with)", "negotiat\\w+", "quarter", "monitor\\w*", "track\\w*"),
          followUp: "What should the team do in the next month?",
          advice: "End with two or three steps, each with a time, such as testing in one region before the next quarter.",
        },
      ],
      maxFollowUps: 2,
      hints: ["Use this order: the action, what it is worth against the goal, the main risk, the next steps."],
      passed: "Thank you, that is clear.",
      movedOn: "Thank you.",
    },
  ],
  facts: [
    { id: "goal", ask: anyOf("goals?", "targets?", "objectives?", "aims?", "success", "time ?frames?", "timelines?", "by when", "how long", "deadline", "expect\\w*", "want to achieve"), answer: "The owner wants operating profit back to about Rp 50 billion a year, within two years." },
    { id: "products", ask: anyOf("products?", "sku", "skus", "pack sizes?", "what (do|does) (they|it|the company|the client) (sell|make)", "crisps", "range"), answer: "Cassava and tempeh crisps, sold in one pack size." },
    { id: "price", ask: anyOf("list price", "prices?", "pricing", "how much (is|does) (a|one|each) pack"), answer: "The list price is Rp 5,000 a pack in every channel. It has not changed in two years." },
    { id: "places", ask: anyOf("where", "geograph\\w+", "regions?", "countr(y|ies)", "export\\w*", "cit(y|ies)", "locations?"), answer: "They sell in Java and Bali only. We have no split by region." },
    { id: "channel-names", to: 1, ask: anyOf("channels?", "distribut\\w+", "retailers?", "customers?", "how (do|does) (they|it|the company) sell", "outlets?", "shops?", "stores?"), answer: "They sell through three channels: small traditional shops, served by distributors; minimarket chains; and online." },
    { id: "numbers-later", to: 1, ask: anyOf("costs?", "revenues?", "sales", "margins?", "profits?", "volumes?", "trade spend", "promotions?", "discounts?", "financials?"), answer: "I have figures on that. Set out your approach first, and then I will share them." },
    { id: "competitors", ask: anyOf("competit\\w+", "rivals?", "other (brands|players|companies)"), answer: "A larger rival started weekly price cuts in minimarkets in late 2024. We do not have its sales or its prices." },
    { id: "market", ask: anyOf("market (growth|size|growing|trend\\w*)", "(is|how) the (overall )?market", "industry", "demand"), answer: "The snack market in Java and Bali grew by about 6% last year. We do not have its total size." },
    { id: "capacity", ask: anyOf("capacity", "factor(y|ies)", "utili[sz]ation", "production lines?"), answer: "The factory runs at about 85% of its capacity." },
    { id: "trade-spend-meaning", to: 2, ask: anyOf("(what is|what's|define|meaning of|in|mean by|includes?) (the )?trade[- ]spend", "trade[- ]spend (mean|include|cover)\\w*"), answer: "Trade spend is the money given to shops and distributors: shelf fees, rebates and promotions." },
    { id: "ingredients", from: 2, ask: anyOf("ingredients?", "raw materials?", "packaging", "cooking oil", "palm oil", "make a pack", "variable costs?", "production costs?"), answer: "Cooking oil and packaging became more expensive, so the cost of making a pack rose from Rp 2,400 to Rp 2,500." },
    { id: "fixed", from: 2, ask: anyOf("fixed costs?", "overheads?", "salar(y|ies)", "warehouse", "rent"), answer: "Fixed costs rose by Rp 3.5 billion because the company opened a second warehouse." },
    { id: "delivery", from: 2, ask: anyOf("delivery", "logistics", "shipping", "transport"), answer: "Delivery costs Rp 500 a pack to traditional shops, Rp 300 to minimarkets and Rp 900 online. That did not change." },
    { id: "channel-split", from: 2, ask: anyOf("channels?", "by (customer|retailer|outlet|shop|store)s?", "per (customer|retailer|outlet|shop|store)", "minimarkets?", "traditional shops?", "online", "types? of (shop|store|customer|retailer)s?"), exhibitId: "channel-split", answer: "Yes, we have that. Here is the split by channel." },
    { id: "promotion-split", from: 3, ask: anyOf("promotions?", "promos?", "in(side)? (the )?trade[- ]spend", "trade[- ]spend (include|cover|made|break)\\w*", "(break\\w*|split) (\\w+ ){0,3}trade[- ]spend", "price cuts?", "types? of trade spend"), exhibitId: "promotions", answer: "Yes. In minimarkets, shelf fees and rebates stayed at 14% of gross sales, and promotions rose from 6% to 16%. This is what they ran in 2025." },
    { id: "statement", from: 2, fallback: true, ask: anyOf("costs?", "revenues?", "sales", "margins?", "profits?", "volumes?", "packs?"), exhibitId: "profit-statement", answer: "" },
    { id: "contracts", from: 3, ask: anyOf("contracts?", "agreements?", "terms", "commit\\w*", "locked in", "notice period"), answer: "Promotion plans are agreed with the minimarket chains every quarter. Shelf fees and rebates are fixed in yearly contracts." },
  ],
  exhibits: [
    {
      id: "profit-statement",
      title: "Profit statement of Renyah Raya, 2024 and 2025",
      columns: ["Rp billion", "2024", "2025"],
      groups: [
        {
          rows: [
            { label: "Gross sales at list price", values: [450, 500], digits: 1 },
            { label: "Trade spend", values: [57.5, 92], digits: 1 },
            { label: "Net sales", values: [392.5, 408], digits: 1, total: true },
            { label: "Ingredients and packaging", values: [216, 250], digits: 1 },
            { label: "Delivery", values: [42, 44], digits: 1 },
            { label: "Fixed costs", values: [80.5, 84], digits: 1 },
            { label: "Operating profit", values: [54, 30], digits: 1, total: true },
          ],
        },
        { label: "Million packs", rows: [{ label: "Packs sold", values: [90, 100] }] },
      ],
      note: "Trade spend is what the company gives to shops and distributors: shelf fees, rebates and promotions.",
    },
    {
      id: "channel-split",
      title: "Packs, trade spend and earnings per pack by channel",
      columns: ["Channel", "2024", "2025"],
      groups: [
        { label: "Packs sold, million", rows: [{ label: "Traditional shops", values: [60, 52] }, { label: "Minimarkets", values: [25, 42] }, { label: "Online", values: [5, 6] }] },
        {
          label: "Trade spend, share of gross sales",
          rows: [{ label: "Traditional shops", values: [10, 10], suffix: "%" }, { label: "Minimarkets", values: [20, 30], suffix: "%" }, { label: "Online", values: [10, 10], suffix: "%" }],
        },
        {
          label: "Earned per pack before fixed costs, Rp",
          rows: [{ label: "Traditional shops", values: [1600, 1500] }, { label: "Minimarkets", values: [1300, 700] }, { label: "Online", values: [1200, 1100] }],
        },
      ],
      note: "The list price is Rp 5,000 a pack in every channel, in both years.",
    },
    {
      id: "promotions",
      title: "Promotions in minimarkets, 2025",
      columns: ["Promotion", "Spend, Rp billion", "Extra packs, million"],
      groups: [
        {
          rows: [
            { label: "Weekly price cuts", values: [19.8, 6], digits: 1 },
            { label: "Multi-buy offer", values: [8.7, 5], digits: 1 },
            { label: "Front-of-store displays", values: [5.1, 5], digits: 1 },
            { label: "Total", values: [33.6, 16], digits: 1, total: true },
          ],
        },
      ],
      barColumn: 0,
      note: "Extra packs would not have been sold without the promotion. Each one earns Rp 1,500 before the cost of the promotion.",
    },
  ],
  unknown: "We do not have that. Is there something else you want to ask, or can you go on with what you have?",
  closing: "That is the end of the case. You can now read your feedback and compare your answers with the model answer.",
  criteria: [
    {
      name: "Structure",
      description: "Breaks the problem into clear, separate drivers of profit and clarifies the goal first.",
      checks: [
        { step: "opening", check: "asked-goal" },
        { step: "opening", check: "asked-business" },
        ...["revenue", "costs", "mix", "net-price", "market"].map((check) => ({ step: "structure", check })),
      ],
      enough: 6,
      needs: "structure",
      stretch: "Say which driver you would test first and what result would change your mind.",
    },
    {
      name: "Analysis",
      description: "Reads the exhibits, finds what matters and asks for the right next split.",
      checks: [
        ...["profit-fell", "trade-spend", "asked-split"].map((check) => ({ step: "first-exhibit", check })),
        { step: "analysis", check: "minimarkets" },
        ...["displays", "multi-buy"].map((check) => ({ step: "second-exhibit", check })),
      ],
      stretch: "End each exhibit with one sentence that says what it means for the owner.",
    },
    {
      name: "Numbers",
      description: "Sets up the calculations correctly and reaches the right answers.",
      checks: [
        { step: "analysis", check: "trade-spend-cost" },
        { step: "second-exhibit", check: "price-cut-loss" },
      ],
      stretch: "Compare each result with a known total straight away, such as the Rp 24 billion fall in profit.",
    },
    {
      name: "Recommendation",
      description: "Gives a clear action with its value, a risk and next steps.",
      checks: ["action", "impact", "risk", "next-steps"].map((check) => ({ step: "recommendation", check })),
      stretch: "Add what is left to close: how much of the goal your actions reach and where the rest could come from.",
    },
  ],
  scoreCommunication: true,
  limits:
    "These are fixed rules that look for words, numbers and answer length in English. They cannot judge whether your logic holds, whether an unusual idea is good, or how you sound. A sound structure in unusual words may score too low, and the right words without a sound argument may score too high. Ask a person for that view.",
  modelAnswer: [
    { heading: "The answer in one sentence", body: "Stop the weekly price cuts and the multi-buy offer in minimarkets, keep the displays, and raise the list price by Rp 100 a pack. Together that takes operating profit from Rp 30 billion to about Rp 50 billion." },
    {
      heading: "A possible structure",
      body: "Profit is what the company keeps on each pack, times packs sold, less fixed costs. So look at the list price, what is lost to trade spend, the cost of each pack, volume and channel mix, fixed costs, and what rivals did. Other structures are fine if they cover the same ground.",
    },
    {
      heading: "What the profit statement shows",
      body: "Gross sales grew by 11%, but operating profit fell from Rp 54 billion to Rp 30 billion, and from 13.8% to 7.4% of net sales. Trade spend grew by 60%, far faster than any other line.",
    },
    {
      heading: "Where the Rp 24 billion went",
      body: "Higher trade spend in minimarkets cost Rp 21 billion: 42 million packs, times Rp 5,000, times 10 percentage points. Dearer ingredients cost Rp 10 billion and fixed costs Rp 3.5 billion more. Growth in packs gave back Rp 10.5 billion.",
    },
    {
      heading: "Which promotions pay back",
      body: "At Rp 1,500 for each extra pack, the weekly price cuts earned Rp 9 billion and cost Rp 19.8 billion, a loss of Rp 10.8 billion. The multi-buy offer lost Rp 1.2 billion. Displays earned Rp 2.4 billion more than they cost.",
    },
    {
      heading: "Does it reach the goal?",
      body: "Stopping the two offers adds Rp 12 billion and brings profit to Rp 42 billion. A list price rise of Rp 100 a pack would add about Rp 7.9 billion on the 89 million packs that remain, if no volume is lost. That gives about Rp 49.9 billion, so there is almost no room for error.",
    },
    {
      heading: "Risks and next steps",
      body: "Minimarkets may give shelf space to the rival, and some buyers may leave after a price rise. So test both changes in one region for a quarter, use the next quarterly promotion plan to swap price cuts for displays, and track packs sold and profit per pack each week.",
    },
  ],
};

/** A gain must be an amount or a percentage, not a stray digit such as "2 steps". */
function statesAnAmount(text: string): boolean {
  return /(?:\b(?:rp|idr)\.?\s*\d)|(?:\d\s*(?:%|percent|billion|bn|miliar|million|juta)\b)|(?:\d\s*%)/i.test(text);
}
