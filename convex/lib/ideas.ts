import { mentions, normalize, quoteOnPage, words } from "./rules";
import { askModel, type Page } from "./services";

const kinds = ["sight", "food", "activity", "event"] as const;

/** fame: how many of the pages read mention the place, counted in code. */
export type Idea = { name: string; kind: (typeof kinds)[number]; quote: string; url: string; externalId: string; fame: number };

/** Keeps an entry only if its name and sentence really are on the page it names. */
function checked(raw: unknown, pages: Page[], city: string, kindOf: (i: any) => Idea["kind"] | undefined): Idea[] {
  const texts = pages.map((p) => ` ${words(p.text)} `);
  return (Array.isArray(raw) ? raw : []).flatMap((i: any): Idea[] => {
    const page = pages.find((p) => p.url === i?.url);
    const kind = kindOf(i);
    const quote = String(i?.quote ?? "");
    if (!page || !kind || typeof i.name !== "string" || !quoteOnPage(page.text, quote)) return [];
    if (!words(page.text).includes(words(i.name)) || !mentions(quote, i.name, city)) return [];
    return [{ name: i.name.slice(0, 80), kind, quote: quote.slice(0, 400), url: page.url, externalId: `${kind === "event" ? "event" : "web"}:${normalize(i.name)}`, fame: texts.filter((t) => t.includes(` ${words(i.name)} `)).length }];
  });
}

export async function findIdeas(city: string, pages: Page[]): Promise<Idea[]> {
  if (!pages.length) throw new Error("The web search returned no pages");
  const out = await askModel(
    `List up to 18 popular places in ${city}, starting with the ones the most pages recommend. Each must be one specific, named place a person can go to: ` +
      `never a tour product, a list heading or general advice. name is just that proper name, written as on the page. ` +
      `Give one place per entry: split "A and B" into two. Return {"ideas":[{"name","kind","quote","url"}]}. ` +
      `kind is exactly one of ${kinds.join(", ")}. quote is one whole sentence copied from the page that mentions it.`,
    pages,
  );
  const kept = checked(out.ideas, pages, city, (i) => kinds.find((k) => k === i?.kind));
  // Nothing passing the checks is a failure, not a result worth caching for a week.
  if (!kept.length) throw new Error("No web idea passed the quote check");
  return kept;
}

/** Events on the trip's dates. An empty list is a real answer: there may be none. */
export async function findEvents(city: string, pages: Page[], start: string, end: string): Promise<Idea[]> {
  if (!pages.length) return [];
  const out = await askModel(
    `List up to 8 specific named events in ${city} that take place on any day from ${start} to ${end}. ` +
      `Leave out an event unless the page shows it happens then; return an empty list if there are none. ` +
      `Return {"ideas":[{"name","quote","url"}]}. quote is one whole sentence copied from the page that names the event, preferably the one giving its dates.`,
    pages,
  );
  return checked(out.ideas, pages, city, () => "event");
}
