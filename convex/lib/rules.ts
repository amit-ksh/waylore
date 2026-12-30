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

/** The words that identify a place: not the city, not filler. */
export function telling(name: string, city = ""): string[] {
  const skip = new Set([...words(city).split(" "), "the", "and", "shree", "sri"]);
  const own = words(name).split(" ").filter((w) => w.length >= 3 && !skip.has(w));
  return own.length ? own : [words(name)];
}

/** How much of a name appears in a text, from 0 to 1. */
export function nameScore(text: string, name: string, city = ""): number {
  const hay = ` ${words(text)} `;
  const own = telling(name, city);
  return own.filter((w) => hay.includes(` ${w} `)).length / own.length;
}

const COMMON = new Set("park garden gardens temple market bazaar palace fort museum gallery road street circle lake church hall centre center house restaurant cafe hotel national summer".split(" "));

/** True when the text uses a word that singles this place out, so a quote or pin is about it and not just any park. */
export function mentions(text: string, name: string, city = ""): boolean {
  const older = alsoKnownAs(city).flatMap((c) => words(c).split(" "));
  const own = telling(name, city).filter((w) => !older.includes(w));
  const special = own.filter((w) => !COMMON.has(w));
  const hay = ` ${words(text)} `;
  return (special.length ? special : own.length ? own : [words(name)]).some((w) => hay.includes(` ${w} `));
}

/** The entry whose name is closest to this one, counting words missing on either side. Equal ones keep their order. */
export const closestName = <T extends { name?: string }>(found: T[], name: string, city = ""): T | undefined => {
  const score = (x: T) => nameScore(x.name ?? "", name, city) + nameScore(name, x.name ?? "", city);
  return found.filter((x) => mentions(x.name ?? "", name, city)).sort((a, b) => score(b) - score(a))[0];
};

/** "K. R. Market" and "KR Market" are spelt differently but written the same once dots and spaces go. */
export const sameSpelling = (a: string, b: string) => words(a).replaceAll(" ", "") === words(b).replaceAll(" ", "");

/** Two names for one place: every telling word of the shorter is in the longer. */
export const sameName = (a: string, b: string, city = "") => nameScore(a, b, city) === 1 || nameScore(b, a, city) === 1;

const LOOKALIKE = /\b(station|constituency|district|regency|province|municipality|taluk|election|film|list of|accident|bombing|logo|map|plan of|diagram)\b/i;

/** True when a title is really about the place, and not, say, the metro station named after it or the whole region it lies in. */
export const titleFits = (title: string, name: string, city: string, least: number) =>
  nameScore(title, name, city) >= least && (!LOOKALIKE.test(title) || LOOKALIKE.test(name));

/** A museum's article often shows one of its paintings. Only a file named after the museum is taken as a picture of it. */
export const showsPlace = (file: string, name: string, city = "") =>
  !/\b(museum|gallery)\b/i.test(name) || telling(name, city).some((w) => words(file).replaceAll(" ", "").includes(w));

// Cities still widely written about under an older name.
const OLDER_NAME: Record<string, string> = {
  bengaluru: "Bangalore", mumbai: "Bombay", chennai: "Madras", kolkata: "Calcutta", mysuru: "Mysore", kochi: "Cochin", pune: "Poona", varanasi: "Benares",
  thiruvananthapuram: "Trivandrum", puducherry: "Pondicherry", vadodara: "Baroda", prayagraj: "Allahabad", gurugram: "Gurgaon", mangaluru: "Mangalore",
  kozhikode: "Calicut", yangon: "Rangoon", beijing: "Peking", guangzhou: "Canton",
};
export const alsoKnownAs = (city: string): string[] => (OLDER_NAME[words(city)] ? [OLDER_NAME[words(city)]] : []);

const CURRENCY: Record<string, string> = {
  in: "INR", us: "USD", gb: "GBP", jp: "JPY", cn: "CNY", kr: "KRW", th: "THB", vn: "VND", id: "IDR", my: "MYR", sg: "SGD", ph: "PHP", lk: "LKR", np: "NPR",
  ae: "AED", sa: "SAR", tr: "TRY", eg: "EGP", za: "ZAR", ke: "KES", ng: "NGN", ma: "MAD", au: "AUD", nz: "NZD", ca: "CAD", mx: "MXN", br: "BRL", ar: "ARS",
  cl: "CLP", co: "COP", pe: "PEN", ch: "CHF", se: "SEK", no: "NOK", dk: "DKK", pl: "PLN", cz: "CZK", hu: "HUF", ro: "RON", il: "ILS", hk: "HKD", tw: "TWD",
  ...Object.fromEntries("at be hr cy ee fi fr de gr ie it lv lt lu mt nl pt sk si es".split(" ").map((c) => [c, "EUR"])),
};
export const currencyOf = (countryCode?: string): string | undefined => CURRENCY[(countryCode ?? "").toLowerCase()];

/** How far from its middle a city is searched, in metres. An island or a small state says its own. */
export const CITY_REACH = 12_000;
export type Found = { name?: string; city?: string; state?: string; result_type?: string; category?: string; lat: number; lon: number; rank?: { importance?: number } };
type Hit = { properties: Found; bbox?: number[] };

/**
 * What a traveller means by a name. "Bali" is the island, not a village in Rajasthan, so an island or a small
 * state wins when the best town of that name is little known. A place too large to explore from one middle never does.
 */
export function pickPlace(typed: string, town?: Hit, anything: Hit[] = []): { at: Found; name: string; reach?: number } | null {
  const wanted = words(typed.split(",")[0]);
  const wide = (h?: Hit) => (h && (h.properties.result_type === "state" || (h.properties.result_type === "amenity" && h.properties.category === "populated_place")) ? h : undefined);
  const reachOf = ({ bbox: b }: Hit) => {
    if (b?.length !== 4) return Infinity;
    const across = (b[2] - b[0]) * 111_320 * Math.cos((((b[1] + b[3]) / 2) * Math.PI) / 180);
    return Math.hypot(across, (b[3] - b[1]) * 110_540) / 2;
  };
  const region = [...anything, ...(town ? [town] : [])].find((h) => wide(h) && [h.properties.name, h.properties.state].some((n) => n && [wanted, `${wanted} island`].includes(words(n))) && reachOf(h) < 150_000);
  if (region && (wide(town) || (town?.properties.rank?.importance ?? 0) < 0.5)) {
    const { name, state } = region.properties;
    return { at: region.properties, name: (state && words(state) === wanted ? state : name) ?? typed, reach: Math.round(Math.min(60_000, Math.max(CITY_REACH, reachOf(region)))) };
  }
  return town ? { at: town.properties, name: town.properties.city ?? town.properties.name ?? typed } : null;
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
    // Footnote marks such as [\\[1\\]](...) sit between sentences and would break an exact quote.
    .replace(/\[\\?\[[^\]]{1,14}\]\]\([^)]*\)/g, "")
    .replace(/!\[[^\]]*\]\([^)]*\)/g, "")
    .replace(/\[([^\]]*)\]\([^)]*\)/g, "$1")
    .replace(/^\s{0,3}(#{1,6}|>|[-*+]|\d+\.)\s+/gm, "")
    .replace(/\\([\[\]()_*#.!~-])/g, "$1")
    .replace(/(\*\*|__|\*|`)/g, "")
    .replace(/\[(\d{1,3}|citation needed|edit)\]/gi, "")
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

/** Capitalised words after the first in each sentence: people, places, festivals. */
const properNames = (s: string) =>
  s
    .split(/(?<=[.!?])\s+/)
    .flatMap((part) => (part.match(/[\p{L}\p{M}'’]+/gu) ?? []).slice(1))
    .filter((w) => /^\p{Lu}/u.test(w))
    .flatMap((w) => words(w).split(" "))
    .filter((w) => w.length > 2);

/**
 * What may be shown for an answer. The quoted sentence must be on the page. If the answer has a number or a name that
 * the sentence lacks, only the sentence itself is shown; and if the two are not about the same thing, nothing is.
 * `about` is the question and city, whose own words an answer may repeat.
 */
export function vetAnswer(pageText: string, quote: string, answer: string, about = ""): string | null {
  if (!answer.trim() || !quoteOnPage(pageText, quote)) return null;
  const inQuote = new Set(numbers(quote));
  const said = numbers(answer);
  const theirs = new Set(words(quote).split(" "));
  const known = new Set([...theirs, ...words(about).split(" ")]);
  const figuresHold = said.every((n) => inQuote.has(n));
  if (figuresHold && properNames(answer).every((n) => known.has(n))) return answer.trim();
  const mine = words(answer).split(" ").filter((w) => w.length > 3);
  const shared = mine.filter((w) => theirs.has(w)).length;
  const related = shared / Math.max(1, mine.length) >= 0.4 || (figuresHold ? shared >= 2 : said.some((n) => inQuote.has(n)));
  return related ? quote.trim() : null;
}
