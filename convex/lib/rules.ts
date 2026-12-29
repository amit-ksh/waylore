// Pure rules with no Convex imports, so they can be unit tested without spending credits.

export const DAY = 24 * 60 * 60 * 1000;
export const MAX_SEARCH_CITIES = 2;
/** After this long a job that never finished is treated as lost. */
export const STALE_JOB = 5 * 60 * 1000;
export const TTL = {
  geo: 30 * DAY,
  web: 7 * DAY,
  liveAnswer: 7 * DAY, // hours, prices, events
  answer: 30 * DAY,
  unknown: 1 * DAY,
};

/** Lower case, no punctuation, single spaces. Works in any script. Use this to search whole pages. */
export function words(text: string): string {
  return text.toLowerCase().replace(/[^\p{L}\p{M}\p{N}]+/gu, " ").trim();
}

/** True when the text uses at least one telling word of the name, so a quote or pin is about that place. */
export function mentions(text: string, name: string, city = ""): boolean {
  const skip = new Set([...words(city).split(" "), "the", "and", "shree", "sri"]);
  const telling = words(name).split(" ").filter((w) => w.length >= 3 && !skip.has(w));
  const hay = ` ${words(text)} `;
  return (telling.length ? telling : [words(name)]).some((w) => hay.includes(` ${w} `));
}

/** Cache key form, capped in length. Never search inside this: it cuts long text off. */
export const normalize = (text: string) => words(text).slice(0, 200);

export function answerTtl(question: string): number {
  return /\b(open|opens|close|closes|closed|hours?|timings?|price|cost|fee|ticket|today|tonight|weekend|events?)\b/i.test(question)
    ? TTL.liveAnswer
    : TTL.answer;
}

export const questionQuery = (question: string, city: string) => normalize(`${question} ${city}`);

/** The JSON object in a model reply, even when wrapped in code fences or commentary. */
export function jsonObject(reply: string): any {
  const text = reply.replace(/<think>[\s\S]*?<\/think>/g, "");
  try {
    return JSON.parse(text.slice(text.indexOf("{"), text.lastIndexOf("}") + 1));
  } catch {
    return null;
  }
}

/** Markdown to the words a reader sees, so a copied sentence still matches its page. */
export function plainText(markdown: string): string {
  return markdown
    .replace(/!\[[^\]]*\]\([^)]*\)/g, "")
    .replace(/\[([^\]]*)\]\([^)]*\)/g, "$1")
    .replace(/^\s{0,3}(#{1,6}|>|[-*+]|\d+\.)\s+/gm, "")
    .replace(/(\*\*|__|\*|`)/g, "")
    .replace(/[ \t]+/g, " ")
    .replace(/\n{3,}/g, "\n\n")
    .trim();
}

const squash = (s: string) =>
  s.replace(/[‘’]/g, "'").replace(/[“”]/g, '"').replace(/\s+/g, " ").trim().toLowerCase();

const numbers = (s: string) => (s.replace(/(\d),(?=\d)/g, "$1").match(/\d+(?:\.\d+)?/g) ?? []);

/** The sentence must be on the page. */
export function quoteOnPage(pageText: string, quote: string): boolean {
  const q = squash(quote);
  return q.length >= 20 && squash(pageText).includes(q);
}

/** The sentence must be on the page, and every number in the answer must be in the sentence. */
export function checkAnswer(pageText: string, quote: string, answer: string): boolean {
  if (!answer.trim() || !quoteOnPage(pageText, quote)) return false;
  const inQuote = new Set(numbers(quote));
  return numbers(answer).every((n) => inQuote.has(n));
}
