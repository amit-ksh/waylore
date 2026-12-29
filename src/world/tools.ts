/** Buttons outside the map that move its camera. Null until the map has loaded. */
export type MapTools = { tilt: () => boolean; findMe: () => Promise<boolean> };
let tools: MapTools | null = null;
export const setMapTools = (t: MapTools | null) => (tools = t);
export const mapTools = () => tools;
