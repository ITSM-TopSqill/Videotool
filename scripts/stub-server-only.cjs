/**
 * Node worker preload: `server-only` throws outside the Next.js bundler.
 * Workers that share Next server modules need this no-op before tsx loads.
 */
const Module = require("module");
const originalLoad = Module._load;
Module._load = function stubServerOnly(request, parent, isMain) {
  if (request === "server-only") return {};
  return originalLoad.apply(this, arguments);
};
