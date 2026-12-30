import { describe, expect, it } from "vitest";
import { TTL, answerTtl, closestName, currencyOf, jsonObject, mentions, normalize, pickPlace, plainText, quoteOnPage, sameName, sameSpelling, showsPlace, titleFits, vetAnswer, words } from "../../convex/lib/rules";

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
  const quote = "The glass house was completed in 1889.";
  it("shows an answer its sentence fully supports", () => {
    expect(vetAnswer(page, quote, "It was built in 1889.")).toBe("It was built in 1889.");
  });
  it("falls back to the sentence when the answer adds a figure of its own", () => {
    expect(vetAnswer(page, quote, "It was completed in 1889, though some say 1890.")).toBe(quote);
    expect(vetAnswer(page, "Entry to the garden costs ₹30 for adults.", "Entry to the garden costs adults a small fee, set in 2019.")).toBe("Entry to the garden costs ₹30 for adults.");
  });
  it("falls back to the sentence when the answer names something of its own", () => {
    const shows = "It holds two flower shows and has over 1,000 species of plants.";
    expect(vetAnswer(shows, shows, "Lalbagh is known for plants and flower shows around Republic Day.", "What is Lalbagh known for? Bengaluru")).toBe(shows);
    expect(vetAnswer(shows, shows, "Lalbagh is known for its plants and two flower shows.", "What is Lalbagh known for? Bengaluru")).toBe("Lalbagh is known for its plants and two flower shows.");
    expect(vetAnswer(page, quote, "The architect was John Cameron.", "Who designed it?")).toBeNull();
  });
  it("shows nothing when the sentence is about something else, or the answer is empty", () => {
    expect(vetAnswer(page, quote, "It is 45 metres tall.")).toBeNull();
    expect(vetAnswer(page, "The glass house was moved in 1999.", "It was moved in 1999.")).toBeNull();
    expect(vetAnswer(page, quote, "")).toBeNull();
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
  it("removes footnote marks, so a sentence next to one can still be quoted", () => {
    const page = plainText("One of the busiest in Asia.[\\[1\\]](https://en.wikipedia.org/wiki/K._R._Market#cite_note-1) K R Market was established in 1928.[2]");
    expect(page).toBe("One of the busiest in Asia. K R Market was established in 1928.");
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
    expect(mentions("A lovely park for children.", "Cubbon Park", "Bengaluru")).toBe(false);
  });
  it("knows when two names are one place", () => {
    expect(sameSpelling("K. R. Market", "KR Market")).toBe(true);
    expect(sameSpelling("K. R. Market", "City Market")).toBe(false);
    expect(sameName("Lalbagh Botanical Gardens", "Lalbagh", "Bengaluru")).toBe(true);
    expect(sameName("Jawahar Bal Bhavan Childrens Park", "Cubbon Park", "Bengaluru")).toBe(false);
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

describe("which pin is meant", () => {
  const named = (...names: string[]) => names.map((name) => ({ name }));
  it("takes the closest name, not the first that shares a word", () => {
    expect(closestName(named("Ulu", "Ulu Petanu", "Ulu Cliffhouse"), "Ulu Cliffhouse", "Bali")?.name).toBe("Ulu Cliffhouse");
    expect(closestName(named("Partial viewpoint on Mount Agung", "Mount Batur"), "Mount Batur", "Bali")?.name).toBe("Mount Batur");
  });
  it("finds nothing when no name fits", () => {
    expect(closestName(named("Jalan Raya", ""), "Tirta Empul", "Bali")).toBeUndefined();
  });
});

describe("what a name means", () => {
  // Shapes and figures as Geoapify returned them.
  const hit = (name: string, state: string, result_type: string, importance: number | undefined, bbox: number[], category = "administrative") => ({ properties: { name, state, result_type, category, lat: bbox[1], lon: bbox[0], rank: { importance } }, bbox });
  const village = hit("Bali", "Rajasthan", "city", 0.16, [73.25, 25.15, 73.33, 25.23]);
  const island = hit("Bali Island", "Bali", "amenity", 0.61, [114.43, -8.85, 115.71, -8.06], "populated_place");

  it("takes the island over a little known village, and looks across it", () => {
    expect(pickPlace("bali", village, [island])).toMatchObject({ name: "Bali", at: { name: "Bali Island" }, reach: 60_000 });
    expect(pickPlace("Bali, Indonesia", village, [island])?.name).toBe("Bali");
  });
  it("takes a small state over a town elsewhere", () => {
    const town = hit("Goa", "Camarines Sur", "city", 0.39, [123.45, 13.66, 123.53, 13.74]);
    expect(pickPlace("goa", town, [hit("Goa", "Goa", "state", undefined, [73.68, 14.75, 74.34, 15.8])])).toMatchObject({ name: "Goa", at: { state: "Goa" }, reach: 60_000 });
  });
  it("keeps a well known city, even when a state shares its name", () => {
    const city = hit("New York", "New York", "city", 0.88, [-74.26, 40.48, -73.7, 40.92]);
    const found = pickPlace("new york", city, [hit("New York", "New York", "state", undefined, [-79.76, 40.48, -71.79, 45.02])]);
    expect(found).toMatchObject({ name: "New York", at: { result_type: "city" } });
    expect(found?.reach).toBeUndefined();
  });
  it("never takes a place too large to explore, or one of another name", () => {
    const town = hit("Georgia Center", "Vermont", "city", 0.4, [-73.23, 44.65, -73.04, 44.8]);
    expect(pickPlace("georgia", town, [hit("Georgia", "Georgia", "state", undefined, [-85.61, 30.36, -80.75, 35])])?.name).toBe("Georgia Center");
    expect(pickPlace("nowhere", undefined, [island])).toBeNull();
    expect(pickPlace("nowhere", undefined, [])).toBeNull();
  });
  it("gives a small island only the reach of a city", () => {
    const santorini = hit("Santorini", "South Aegean", "amenity", 0.58, [25.35, 36.33, 25.49, 36.48], "populated_place");
    expect(pickPlace("santorini", santorini, [santorini])?.reach).toBe(12_000);
  });
});

it("does not take the article of a whole region for one place in it", () => {
  expect(titleFits("Tabanan Regency", "Jatiluwih", "Bali", 0)).toBe(false);
  expect(titleFits("Ubud Monkey Forest", "Sacred Monkey Forest Sanctuary", "Bali", 0)).toBe(true);
});

it("does not show a painting as the picture of its museum", () => {
  expect(showsPlace("Czesław_Mystkowski_Reclining_nude.jpeg", "Museum Pasifika", "Bali")).toBe(false);
  expect(showsPlace("AgungRaiMuseum.JPG", "Agung Rai Museum of Art (ARMA)", "Bali")).toBe(true);
  expect(showsPlace("Bali_Museum.jpg", "Museum Bali", "Bali")).toBe(true);
  expect(showsPlace("Lurking_tiger.jpg", "Bannerghatta National Park", "Bengaluru")).toBe(true);
});
