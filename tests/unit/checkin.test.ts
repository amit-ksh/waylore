import { ConvexError } from "convex/values";
import { describe, expect, it } from "vitest";
import { checkinArea, checkinMetres } from "../../convex/lib/geo";
import { isDone, reason, worthOf } from "../../shared/play";

describe("where a check-in counts", () => {
  it("is 150 metres, and more for places too big for that", () => {
    const at = (name: string, kind = "sight") => checkinMetres({ name, kind });
    for (const name of ["Vidhana Soudha", "Bangalore Palace", "Tanah Lot", "Parkland Gallery", "Lake Museum"]) expect(at(name), name).toBe(150);
    for (const name of ["Cubbon Park", "Lal Bagh", "Sankey Tank", "Echo Beach", "Tegallalang Rice Terrace"]) expect(at(name), name).toBe(500);
    for (const name of ["Bannerghatta National Park", "Mount Batur", "Bali Safari & Marine Park"]) expect(at(name), name).toBe(2000);
    expect(at("The Park Cafe", "food")).toBe(150);
  });
  it("is the whole city for a place without a pin, and nowhere when the city has none either", () => {
    const stop = { name: "Kecak fire dance", kind: "event" };
    expect(checkinArea({ ...stop, lat: 1, lng: 2 }, { lat: 5, lng: 6 })).toEqual({ lat: 1, lng: 2, radius: 150, pinned: true });
    expect(checkinArea(stop, { lat: 5, lng: 6, reach: 60_000 })).toEqual({ lat: 5, lng: 6, radius: 60_000, pinned: false });
    expect(checkinArea(stop, { lat: 5, lng: 6 })?.radius).toBe(12_000);
    expect(checkinArea(stop, {})).toBeNull();
  });
  it("pays less without a pin, and is then finished", () => {
    expect([worthOf("main", { lat: 1 }), worthOf("main", {}), worthOf("side", { lat: 1 }), worthOf("side", {})]).toEqual([100, 30, 40, 10]);
    expect([isDone(undefined, {}), isDone({ method: "visited" }, {}), isDone({ method: "visited" }, { lat: 1 }), isDone({ method: "verified" }, { lat: 1 })]).toEqual([false, true, false, true]);
  });
});

it("shows the server's own words, and never its framing", () => {
  expect(reason(new ConvexError("Get within 150 m of it at noon"))).toBe("Get within 150 m of it at noon");
  expect(reason(new Error("[Request ID: 1] Server Error"))).toMatch(/^That did not work/);
});
