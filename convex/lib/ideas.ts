import { normalize, quoteOnPage } from "./rules";
import { askModel, type Page } from "./services";

const kinds = ["sight", "food", "activity", "event"] as const;

export type Idea = { name: string; kind: (typeof kinds)[number]; quote: string; url: string; externalId: string };

export async function findIdeas(city: string, pages: Page[]): Promise<Idea[]> {
  if (!pages.length) throw new Error("The web search returned no pages");
  const out = await askModel(
    `List up to 12 popular things to do in ${city}. Return {"ideas":[{"name","kind","quote","url"}]}. ` +
      `kind is one of ${kinds.join(", ")}. quote is a sentence from the page that mentions it.`,
    pages,
  );
  return (Array.isArray(out?.ideas) ? out.ideas : []).flatMap((i: any): Idea[] => {
    const page = pages.find((p) => p.url === i?.url);
    const kind = kinds.find((k) => k === i?.kind);
    const quote = String(i?.quote ?? "");
    // Kept only if both the name and the sentence really are on the page it names.
    if (!page || !kind || typeof i.name !== "string" || !quoteOnPage(page.text, quote)) return [];
    if (!normalize(page.text).includes(normalize(i.name))) return [];
    return [{ name: i.name.slice(0, 80), kind, quote: quote.slice(0, 400), url: page.url, externalId: `web:${normalize(i.name)}` }];
  });
}
