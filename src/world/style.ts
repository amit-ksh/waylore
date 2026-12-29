import type { ExpressionSpecification, LayerSpecification, StyleSpecification } from "maplibre-gl";

// Waylore's own map: bright, quiet land and streets, so the quests are the loudest thing on it.
const c = {
  land: "#f4f3e6",
  town: "#efeddf",
  grass: "#d6efae",
  park: "#bfe889",
  wood: "#a9dc86",
  sand: "#fbeec1",
  water: "#8adcf8",
  waterEdge: "#6bcbec",
  road: "#ffffff",
  edge: "#e2dfcd",
  main: "#fff0b8",
  mainEdge: "#eed98b",
  path: "#e3d9b4",
  rail: "#cfccbd",
  border: "#a9ad9b",
  wall: "#fbf8ee",
  ink: "#3a4136",
  soft: "#6b7364",
};

const name: ExpressionSpecification = ["coalesce", ["get", "name:en"], ["get", "name:latin"], ["get", "name"]];
const grow = (...stops: number[]) => ["interpolate", ["exponential", 1.5], ["zoom"], ...stops] as unknown as ExpressionSpecification;
const cls = (...names: string[]): ExpressionSpecification => ["in", ["get", "class"], ["literal", names]];
const src = "tiles";

const roads: [string, ExpressionSpecification, ExpressionSpecification, number, boolean][] = [
  ["minor", cls("minor", "service", "track"), grow(13, 0.6, 15, 4, 18, 18), 13, false],
  ["street", cls("tertiary", "secondary"), grow(10, 0.6, 13, 3, 15, 8, 18, 26), 10, false],
  ["avenue", cls("primary", "trunk", "motorway"), grow(6, 0.5, 11, 2.6, 14, 8, 18, 32), 6, true],
];

const label = (id: string, layer: string, filter: ExpressionSpecification, size: ExpressionSpecification | number, more: { minzoom?: number; maxzoom?: number; bold?: boolean; color?: string; line?: boolean; caps?: boolean } = {}): LayerSpecification => ({
  id,
  type: "symbol",
  source: src,
  "source-layer": layer,
  filter,
  ...(more.minzoom === undefined ? {} : { minzoom: more.minzoom }),
  ...(more.maxzoom === undefined ? {} : { maxzoom: more.maxzoom }),
  layout: {
    "text-field": name,
    "text-font": [more.bold ? "Noto Sans Bold" : "Noto Sans Regular"],
    "text-size": size,
    "text-max-width": 7,
    ...(more.caps ? { "text-transform": "uppercase", "text-letter-spacing": 0.08 } : {}),
    ...(more.line ? { "symbol-placement": "line" } : {}),
  },
  paint: { "text-color": more.color ?? c.ink, "text-halo-color": "rgba(255,255,255,0.92)", "text-halo-width": 1.6 },
});

export const mapStyle: StyleSpecification = {
  version: 8,
  projection: { type: "globe" },
  glyphs: "https://tiles.openfreemap.org/fonts/{fontstack}/{range}.pbf",
  sources: { [src]: { type: "vector", url: "https://tiles.openfreemap.org/planet" } },
  light: { anchor: "viewport", color: "#fff8e6", intensity: 0.32, position: [1.3, 210, 35] },
  layers: [
    { id: "land", type: "background", paint: { "background-color": ["interpolate", ["linear"], ["zoom"], 4, "#c4e88a", 9, c.land] } },
    { id: "town", type: "fill", source: src, "source-layer": "landuse", filter: cls("residential", "commercial", "industrial"), paint: { "fill-color": c.town } },
    { id: "wood", type: "fill", source: src, "source-layer": "landcover", filter: cls("wood"), paint: { "fill-color": c.wood, "fill-opacity": 0.8 } },
    { id: "grass", type: "fill", source: src, "source-layer": "landcover", filter: cls("grass", "farmland", "wetland"), paint: { "fill-color": c.grass, "fill-opacity": 0.75 } },
    { id: "sand", type: "fill", source: src, "source-layer": "landcover", filter: cls("sand"), paint: { "fill-color": c.sand } },
    { id: "park", type: "fill", source: src, "source-layer": "park", paint: { "fill-color": c.park, "fill-opacity": 0.85 } },
    { id: "pitch", type: "fill", source: src, "source-layer": "landuse", filter: cls("pitch", "stadium", "cemetery", "playground", "zoo", "garden"), paint: { "fill-color": c.grass } },
    { id: "water", type: "fill", source: src, "source-layer": "water", filter: ["!=", ["get", "brunnel"], "tunnel"], paint: { "fill-color": c.water } },
    { id: "shore", type: "line", source: src, "source-layer": "water", minzoom: 10, paint: { "line-color": c.waterEdge, "line-width": 1.5 } },
    { id: "river", type: "line", source: src, "source-layer": "waterway", paint: { "line-color": c.water, "line-width": grow(8, 0.6, 14, 3, 18, 10) } },
    { id: "border", type: "line", source: src, "source-layer": "boundary", filter: ["all", ["==", ["get", "admin_level"], 2], ["!=", ["get", "maritime"], 1]], paint: { "line-color": c.border, "line-width": grow(1, 0.4, 6, 1.6), "line-opacity": 0.6 } },
    { id: "path", type: "line", source: src, "source-layer": "transportation", minzoom: 14, filter: cls("path", "pedestrian"), layout: { "line-cap": "round" }, paint: { "line-color": c.path, "line-width": grow(14, 1, 18, 5), "line-dasharray": [1.4, 1.4] } },
    ...roads.flatMap(([id, filter, width, minzoom, main]): LayerSpecification[] => [
      { id: `${id}-edge`, type: "line", source: src, "source-layer": "transportation", minzoom, filter, layout: { "line-cap": "round", "line-join": "round" }, paint: { "line-color": main ? c.mainEdge : c.edge, "line-width": width, "line-gap-width": 0, "line-blur": 0 } },
    ]),
    ...roads.map(([id, filter, , minzoom, main]): LayerSpecification => ({
      id,
      type: "line",
      source: src,
      "source-layer": "transportation",
      minzoom,
      filter,
      layout: { "line-cap": "round", "line-join": "round" },
      paint: { "line-color": main ? c.main : c.road, "line-width": id === "minor" ? grow(13, 0.3, 15, 2.8, 18, 15) : id === "street" ? grow(10, 0.3, 13, 2, 15, 6.4, 18, 23) : grow(6, 0.2, 11, 1.6, 14, 6.2, 18, 28) },
    })),
    { id: "rail", type: "line", source: src, "source-layer": "transportation", minzoom: 12, filter: cls("rail", "transit"), paint: { "line-color": c.rail, "line-width": grow(12, 1, 18, 4), "line-dasharray": [3, 2] } },
    {
      id: "buildings",
      type: "fill-extrusion",
      source: src,
      "source-layer": "building",
      minzoom: 14,
      paint: {
        "fill-extrusion-color": ["interpolate", ["linear"], ["coalesce", ["get", "render_height"], 5], 0, c.wall, 30, "#f3ecd9", 90, "#dfe6f7"],
        "fill-extrusion-height": ["interpolate", ["linear"], ["zoom"], 14, 0, 15.2, ["coalesce", ["get", "render_height"], 5]],
        "fill-extrusion-base": ["coalesce", ["get", "render_min_height"], 0],
        "fill-extrusion-opacity": 0.92,
      },
    },
    label("street-name", "transportation_name", cls("primary", "secondary", "tertiary", "minor"), 11.5, { minzoom: 14.5, line: true, color: c.soft }),
    label("water-name", "water_name", ["has", "name"], 12.5, { minzoom: 3, color: "#2d7f9e" }),
    label("park-name", "poi", cls("park", "garden"), 11.5, { minzoom: 14, color: "#3f7a24", bold: true }),
    label("station", "poi", cls("railway"), 11.5, { minzoom: 14, color: c.soft, bold: true }),
    label("suburb", "place", cls("suburb", "neighbourhood", "quarter"), grow(11, 10, 15, 14), { minzoom: 11, maxzoom: 16, color: c.soft, caps: true, bold: true }),
    label("town-name", "place", cls("town", "village"), 12, { minzoom: 8, maxzoom: 14 }),
    label("city-name", "place", cls("city"), grow(4, 11, 11, 20), { minzoom: 4, maxzoom: 11.5, bold: true }),
    label("country", "place", cls("country"), grow(1, 9, 5, 15), { minzoom: 1.6, maxzoom: 7, bold: true, color: c.soft }),
  ],
};
