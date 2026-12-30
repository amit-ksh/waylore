// Stands in for Geoapify, Firecrawl, Fireworks and AssemblyAI during automated tests.
import { createServer } from "node:http";

export const PORT = 4599;
const CITY = { lat: 12.9716, lon: 77.5946 };
const PALACE = "The City Palace was completed in 1887 and welcomes visitors all week.";
const GARDEN = "Green Garden is loved for its glass house and quiet morning walks.";
const DOSA = "Dosa Corner has served crisp dosas to long queues for decades.";
const CHEAP = "Hotel prices are lowest from June to August, when fewer people visit.";
const KITES = "The kite festival fills the sky every January.";
const FAIR = "The Winter Flower Fair returns to the city this January.";

// Real pages open with menus and preamble well before the first place name.
const INTRO = "Plan your visit with our latest guide to the city and the many things around it. ".repeat(8) + "\n\n";
const counts = {};
const seen = [];

export function startStub(port = PORT) {
  const server = createServer(async (req, res) => {
    const url = new URL(req.url, "http://stub");
    const chunks = [];
    for await (const chunk of req) chunks.push(chunk);
    const raw = Buffer.concat(chunks).toString();
    const send = (body, status = 200) => {
      res.writeHead(status, { "content-type": "application/json" });
      res.end(JSON.stringify(body));
    };
    if (url.pathname === "/__stats") return send({ counts, seen });
    if (url.pathname === "/photo.svg") {
      res.writeHead(200, { "content-type": "image/svg+xml", "access-control-allow-origin": "*" });
      return res.end('<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 400 300"><rect width="400" height="300" fill="#6d8f74"/><path d="M0 220l110-90 90 60 80-100 120 130v80H0z" fill="#35573f"/></svg>');
    }
    const host = url.pathname.split("/")[1];
    counts[host] = (counts[host] ?? 0) + 1;
    seen.push({ method: req.method, path: url.pathname, body: host.includes("assemblyai") ? "" : raw });

    if (host === "api.geoapify.com") {
      if (url.pathname.endsWith("/places")) {
        const [group] = url.searchParams.get("categories").split(/[.,]/);
        const names = { tourism: ["City Palace", "Old Temple", "Art Museum"], catering: ["Dosa Corner", "Coffee House", "Café Été"], entertainment: ["Boat Club", "Green Garden"] }[group];
        // A realistic crowd of places, so paging and plan variety are exercised.
        for (let i = 1; i <= 17; i++) names.push(`${group === "tourism" ? "Heritage Site" : group === "catering" ? "Family Restaurant" : "Public Park"} number ${i} with a fairly long name`);
        return send({ features: names.map((name, i) => ({ properties: { name, lat: CITY.lat + i * 0.002, lon: CITY.lon + group.length * 0.001, place_id: `geo-${name}` } })) });
      }
      if (url.pathname.endsWith("/routing")) {
        // A route with one corner, or none when a point is in the sea at 0, 0.
        const points = url.searchParams.get("waypoints").split("|").map((p) => p.split(",").map(Number));
        if (points.some(([lat, lng]) => !lat && !lng)) return send({ message: "No path" }, 400);
        const line = points.flatMap(([lat, lng], i) => (i ? [[points[i - 1][1], lat], [lng, lat]] : [[lng, lat]]));
        return send({ features: [{ geometry: { type: "MultiLineString", coordinates: [line] }, properties: { distance: 900, time: 660, legs: [{ steps: [{ distance: 400, instruction: { text: "Walk north." } }, { distance: 500, instruction: { text: "Turn right onto Palace Road." } }, { distance: 0, instruction: { text: "You have arrived at your destination." } }] }] } }] });
      }
      const text = url.searchParams.get("text");
      if (text.includes("nowhere")) return send({ features: [] });
      if (text.includes(",")) return send({ features: [{ properties: { name: text.split(",")[0], lat: CITY.lat + 0.001, lon: CITY.lon + 0.001, result_type: "amenity", rank: { confidence: 0.9 } } }] });
      return send({ features: [{ properties: { city: text.replace(/\b\w/g, (c) => c.toUpperCase()), country: "India", country_code: "in", ...CITY } }] });
    }

    if (host === "en.wikipedia.org") {
      // Only some places have an article, as in real life.
      const titles = (url.searchParams.get("titles") ?? "").split("|").filter((t) => t && !t.includes(",") && !/Family|Heritage Site|Public Park/.test(t));
      const pages = titles.map((title) => ({ title, pageimage: "View.jpg", thumbnail: { source: `http://127.0.0.1:${port}/photo.svg` }, coordinates: [{ lat: CITY.lat, lon: CITY.lon }] }));
      return send({ query: { pages } });
    }

    if (host === "archive-api.open-meteo.com") {
      // Three years in which January and July are wet, and the rest is dry.
      const time = [];
      for (let t = Date.UTC(2023, 0, 1); t < Date.UTC(2026, 0, 1); t += 86_400_000) time.push(new Date(t).toISOString().slice(0, 10));
      const wet = (d) => ["01", "07"].includes(d.slice(5, 7)) && Number(d.slice(8)) <= 20;
      return send({ daily: { time, temperature_2m_max: time.map(() => 29.4), temperature_2m_min: time.map(() => 18.2), precipitation_sum: time.map((d) => (wet(d) ? 8 : 0)) } });
    }

    if (host === "api.firecrawl.dev") {
      const { query } = JSON.parse(raw);
      if (query.includes("flaky")) return send({ error: "down" }, 500);
      const events = query.startsWith("events");
      if (query.startsWith("best time")) return send({ success: true, data: { web: [{ url: "https://example.org/when", title: "When to go", markdown: `${INTRO}${CHEAP}\n\n${KITES}` }] } });
      return send({ success: true, data: { web: [{ url: events ? "https://example.org/events" : "https://example.org/guide", title: "Guide", markdown: events ? `${INTRO}${FAIR}` : `${INTRO}${PALACE}\n\n${GARDEN}\n\n${DOSA}` }] } });
    }

    if (host === "api.fireworks.ai") {
      const { messages } = JSON.parse(raw);
      const user = messages[1].content;
      const reply = (value) => send({ choices: [{ message: { content: JSON.stringify(value) } }] });
      const page = /<page url="([^"]+)">/.exec(user)?.[1];
      if (user.startsWith("List up to")) {
        if (page.endsWith("events")) return reply({ ideas: [{ name: "Winter Flower Fair", kind: "event", quote: FAIR, url: page }] });
        return reply({
          ideas: [
            { name: "City Palace", kind: "sight", quote: PALACE, url: page },
            { name: "Green Garden", kind: "activity", quote: GARDEN, url: page },
            { name: "Dosa Corner", kind: "food", quote: DOSA, url: page },
            { name: "Invented Tower", kind: "sight", quote: "The Invented Tower is the tallest thing in town by far.", url: page },
          ],
        });
      }
      if (user.startsWith("What do these pages say about the time of year")) {
        return reply({
          notes: [
            { topic: "cheap", months: [6, 7, 8, 9], quote: CHEAP, url: page },
            { topic: "do", name: "kite festival", months: [1], quote: KITES, url: page },
            { topic: "pricey", months: [12], quote: "Prices double in December.", url: page },
          ],
        });
      }
      if (user.startsWith("Question about")) {
        if (/garbled/i.test(user.split("<page")[0])) return send({ choices: [{ finish_reason: "length", message: { content: '{"answer":"It' } }] });
        if (/unicorn/i.test(user.split("<page")[0])) return reply({ answer: "" });
        if (/how tall/i.test(user.split("<page")[0])) return reply({ answer: "It is 45 metres tall.", quote: PALACE, url: page });
        return reply({ answer: "It was completed in 1887.", quote: PALACE, url: page });
      }
      if (user.includes('"currency"')) {
        const lines = user.split("\n").slice(1);
        return reply({ currency: "inr", costs: Object.fromEntries(lines.map((l) => [l.split(".")[0], l.endsWith("(food)") ? 200 : 100])) });
      }
      return reply({ interests: ["gardens", "street food"], pace: "easy", foodNeeds: "vegetarian" });
    }

    if (host === "api.assemblyai.com") {
      if (url.pathname.endsWith("/upload")) return send({ upload_url: "https://cdn.example/audio" });
      if (req.method === "POST") return send({ id: "t1" });
      if (req.method === "DELETE") return send({});
      return send({ status: "completed", text: "I love gardens and street food, slow mornings, vegetarian." });
    }
    send({ error: "unknown" }, 404);
  });
  return new Promise((resolve, reject) => {
    // A stub already running for the browser walkthrough is reused.
    server.once("error", (e) => (e.code === "EADDRINUSE" ? resolve({ close() {} }) : reject(e)));
    server.listen(port, "127.0.0.1", () => resolve(server));
  });
}

if (process.argv[1]?.endsWith("stub.mjs")) await startStub();
