// When to go. The weather is measured, and every other claim keeps the sentence it came from.
import { quoteOnPage, words } from "./rules";
import type { Page } from "./services";

/** One month of an average year: typical low and high in degrees Celsius, and days with rain worth an umbrella. */
export type Month = { low: number; high: number; rainDays: number };
export type Topic = "cheap" | "pricey" | "quiet" | "busy" | "do";
/** months are 1 to 12. name: for "do", what to do then. */
export type Note = { topic: Topic; months: number[]; name?: string; quote: string; url: string };

export const daysIn = (month: number) => new Date(2025, month, 0).getDate();
/** Rain on more than half the days. */
export const isWet = (m: Month | undefined, month: number) => Boolean(m && m.rainDays / daysIn(month) >= 0.5);

type Daily = { time: string[]; temperature_2m_max: (number | null)[]; temperature_2m_min: (number | null)[]; precipitation_sum: (number | null)[] };
/** Averages several years of measured days into one year. Null when a month is missing. */
export function averageYear(d: Daily): Month[] | null {
  const sum = Array.from({ length: 12 }, () => ({ low: 0, high: 0, wet: 0, n: 0 }));
  d.time.forEach((day, i) => {
    const [high, low, rain] = [d.temperature_2m_max[i], d.temperature_2m_min[i], d.precipitation_sum[i]];
    if (high == null || low == null || rain == null) return;
    const m = sum[Number(day.slice(5, 7)) - 1];
    m.high += high;
    m.low += low;
    m.wet += rain >= 3 ? 1 : 0;
    m.n++;
  });
  if (sum.some((m) => m.n < 20)) return null;
  return sum.map((m, i) => ({ low: Math.round(m.low / m.n), high: Math.round(m.high / m.n), rainDays: Math.round((m.wet / m.n) * daysIn(i + 1)) }));
}

const NAMES = ["january", "february", "march", "april", "may", "june", "july", "august", "september", "october", "november", "december"];
// "may" is also a verb, so only a capital counts, and not when a verb follows.
const ONE = "(?:Jan(?:uary)?|Feb(?:ruary)?|Mar(?:ch)?|Apr(?:il)?|May(?!\\s+(?:be|also|not|have|you|I|we|see|find|want|need|vary)\\b)|June?|July?|Aug(?:ust)?|Sept?(?:ember)?|Oct(?:ober)?|Nov(?:ember)?|Dec(?:ember)?)\\b\\.?";
const numberOf = (name: string) => NAMES.findIndex((n) => n.startsWith(name.toLowerCase().replace(".", "").slice(0, 3))) + 1;

/** Every month a sentence names, with ranges filled in: "November to February" is four months. */
export function monthsIn(text: string): number[] {
  const out = new Set<number>();
  const part = "(?:(?:early|mid|late|the end of|end of)[\\s-]+)?";
  for (const [, a, b] of text.matchAll(new RegExp(`\\b(${ONE})\\s*(?:to|through|thru|until|till|–|—|-)\\s*${part}(${ONE})`, "g"))) fill(numberOf(a), numberOf(b));
  for (const [, a, b] of text.matchAll(new RegExp(`\\bbetween\\s+${part}(${ONE})\\s+and\\s+${part}(${ONE})`, "gi"))) fill(numberOf(a), numberOf(b));
  for (const [name] of text.matchAll(new RegExp(`\\b${ONE}`, "g"))) out.add(numberOf(name));
  function fill(from: number, to: number) {
    if (!from || !to) return;
    for (let m = from; ; m = (m % 12) + 1) {
      out.add(m);
      if (m === to) return;
    }
  }
  return [...out].sort((a, b) => a - b);
}

// A claim about price or crowds must use such a word itself.
const SAYS: Record<Exclude<Topic, "do">, RegExp> = {
  cheap: /\b(cheap\w*|low(er|est)?|affordable|deals?|discount\w*|bargain\w*|drop\w*|save|less expensive|off[- ]season|best value|better value)\b/i,
  pricey: /\b(expensive|pric(ey|ier|iest)|high(er|est)?|peak\w*|premium|surge\w*|rise|rises|soar\w*|jump\w*|increase\w*)\b/i,
  quiet: /\b(quiet\w*|fewer|less crowded|uncrowded|low season|off[- ]season|thin\w*|empty|calm\w*)\b/i,
  busy: /\b(busy|busier|busiest|crowd\w*|peak\w*|high season|packed)\b/i,
};
const PRICE = /\b(price\w*|rate|rates|cost\w*|cheap\w*|expensive|pric\w*|fare\w*|deals?|discount\w*|affordable|value|budget)\b/i;

/**
 * Keeps a claim only if its sentence is on the page, says so in its own words, and names the months.
 * The months are read from the sentence by code; the model only says which of them it meant.
 */
export function vetNotes(raw: unknown, pages: Page[]): Note[] {
  const seen = new Set<string>();
  return (Array.isArray(raw) ? raw : []).flatMap((n: any): Note[] => {
    const page = pages.find((p) => p.url === n?.url);
    const quote = String(n?.quote ?? "").trim();
    const topic = n?.topic as Topic;
    if (!page || quote.length > 400 || !quoteOnPage(page.text, quote)) return [];
    const named = monthsIn(quote);
    const meant = new Set((Array.isArray(n.months) ? n.months : []).map(Number));
    const months = named.filter((m) => meant.has(m));
    // A sentence true of most of the year helps nobody choose.
    if (!months.length || months.length > 7) return [];
    let name: string | undefined;
    if (topic === "do") {
      name = String(n.name ?? "").trim().slice(0, 60);
      if (name.length < 3 || !words(quote).includes(words(name))) return [];
    } else if (!SAYS[topic]?.test(quote) || ((topic === "cheap" || topic === "pricey") && !PRICE.test(quote))) return [];
    const id = `${topic}:${name ? words(name) : months.join()}`;
    // Two pages often name one thing slightly differently: "Nyepi" and "Nyepi (Day of Silence)".
    if (seen.has(id) || (name && [...seen].some((s) => s.startsWith("do:") && (s.includes(words(name!)) || words(name!).includes(s.slice(3)))))) return [];
    seen.add(id);
    return [{ topic, months, ...(name ? { name } : {}), quote, url: page.url }];
  });
}
