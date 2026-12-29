const path = require("path");
const { getDefaultConfig } = require("expo/metro-config");

const config = getDefaultConfig(__dirname);
const root = path.resolve(__dirname, "..");
// The rules, the server's types, the artwork and the map style are shared with the website.
config.watchFolders = ["shared", "convex", "public", "src"].map((d) => path.join(root, d));
const inside = path.join(__dirname, path.sep);
const usual = config.resolver.resolveRequest;
config.resolver.resolveRequest = (context, name, platform) => {
  // Shared files use this app's packages, so there is only ever one copy of each.
  const outside = !context.originModulePath.startsWith(inside) && !name.startsWith(".") && !path.isAbsolute(name);
  const from = outside ? { ...context, originModulePath: path.join(__dirname, "index.ts") } : context;
  return (usual ?? context.resolveRequest)(from, name, platform);
};
module.exports = config;
