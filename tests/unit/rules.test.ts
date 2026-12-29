import { describe, expect, it } from "vitest";
import { TTL, answerTtl, checkAnswer, currencyOf, jsonObject, mentions, normalize, plainText, quoteOnPage, titleFits, words } from "../../convex/lib/rules";

const page = "The glass house was completed in 1889.\nEntry to the garden costs ₹30 for adults.";

describe("quote check", () => {
  it("accepts a sentence that is on the page, ignoring line breaks", () => {
    expect(quoteOnPage(page, "completed in 1889. Entry to the garden")).toBe(true);
  });
  it("rejects an invented sentence", () => {
    expect(quoteOnPage(page, "The glass house is open all night.")).toBe(false);
  });
  it("rejects a quote too short to mean anything", () => {
    expect(quoteOnPage(page, "1889.")).toBe(false);
  });
  it("rejects a number the sentence does not contain", () => {
    expect(checkAnswer(page, "The glass house was completed in 1889.", "It was built in 1890.")).toBe(false);
    expect(checkAnswer(page, "The glass house was completed in 1889.", "It was built in 1889.")).toBe(true);
  });
  it("rejects an empty answer", () => {
    expect(checkAnswer(page, "The glass house was completed in 1889.", "")).toBe(false);
  });
});

describe("cache keys and lifetimes", () => {
  it("treats case and punctuation as the same question", () => {
    expect(normalize("  When was this BUILT? ")).toBe(normalize("when was this built"));
  });
  it("keeps non-Latin names", () => {
    expect(normalize("ಬೆಂಗಳೂರು!")).toBe("ಬೆಂಗಳೂರು");
  });
  it("keeps changeable facts for less time", () => {
    expect(answerTtl("What time does it open?")).toBe(TTL.liveAnswer);
    expect(answerTtl("Who built it?")).toBe(TTL.answer);
  });
});

describe("real-world text", () => {
  it("matches a sentence copied from a page written in markdown", () => {
    const page = plainText("## History\n\nThe [glass house](https://x.org) was **completed** in 1889.");
    expect(quoteOnPage(page, "The glass house was completed in 1889.")).toBe(true);
  });
  it("finds a name far down a long page", () => {
    const page = `${"Some preamble about the city. ".repeat(40)}Visit Vidhana Soudha today.`;
    expect(words(page).includes(words("Vidhana Soudha"))).toBe(true);
    expect(normalize(page).length).toBe(200);
  });
  it("requires a quote or pin to be about the place", () => {
    expect(mentions("The entry is free and worth visiting.", "Bangalore Fort", "Bengaluru")).toBe(false);
    expect(mentions("Tippu's fort still stands.", "Bangalore Fort", "Bengaluru")).toBe(true);
    expect(mentions("Lalbagh Botanical Gardens", "Lalbagh", "Bengaluru")).toBe(true);
    expect(mentions("Bengaluru", "Tipu Sultan's Palace", "Bengaluru")).toBe(false);
  });
  it("does not take a metro station's photo for the garden it serves", () => {
    expect(titleFits("Lalbagh metro station", "Lalbagh", "Bengaluru", 0.6)).toBe(false);
    expect(titleFits("Lalbagh Botanical Garden", "Lalbagh", "Bengaluru", 0.6)).toBe(true);
    expect(titleFits("Gandhi Hospital", "Gandhi Bazaar", "Bengaluru", 0.6)).toBe(false);
    expect(titleFits("Tipu Sultan's Summer Palace", "Tipu Sultan's Palace", "Bengaluru", 0.6)).toBe(true);
    expect(titleFits("Yesvantpur Junction railway station", "Yesvantpur railway station", "Bengaluru", 0.6)).toBe(true);
  });
  it("knows common currencies and admits when it does not", () => {
    expect(currencyOf("in")).toBe("INR");
    expect(currencyOf("FR")).toBe("EUR");
    expect(currencyOf("xx")).toBeUndefined();
  });
  it("finds the JSON in a wrapped model reply", () => {
    expect(jsonObject('<think>{no}</think>Here you go:\n```json\n{"a":1}\n```')).toEqual({ a: 1 });
    expect(jsonObject("no json here")).toBeNull();
  });
});
