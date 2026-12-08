// Builds Montra Wrapped into web/dist. Static output, host anywhere.
// Usage: node web/build.mjs [--serve]
import { build, context } from "esbuild";
import { copyFileSync, cpSync, mkdirSync, rmSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const here = dirname(fileURLToPath(import.meta.url));
const out = join(here, "dist");
rmSync(out, { recursive: true, force: true });
mkdirSync(out, { recursive: true });

// Copy the static shell and the runtime assets the app fetches at load and export time.
copyFileSync(join(here, "index.html"), join(out, "index.html"));
cpSync(join(here, "assets"), join(out, "assets"), { recursive: true });
copyFileSync(join(here, "assets", "favicon.svg"), join(out, "favicon.svg"));

const opts = {
  entryPoints: {
    app: join(here, "src", "main.tsx"),
    test: join(here, "src", "test.ts"),
    worker: join(here, "src", "worker.ts"),
  },
  outdir: out,
  bundle: true,
  format: "esm",
  splitting: true,
  chunkNames: "chunks/[name]-[hash]",
  minify: true,
  sourcemap: false,
  target: ["chrome110", "safari16", "firefox115"],
  jsx: "automatic",
  loader: { ".json": "json" },
  external: ["assets/*"],
  define: { "process.env.NODE_ENV": '"production"' },
  logLevel: "info",
};

if (process.argv.includes("--serve")) {
  const ctx = await context(opts);
  await ctx.watch();
  const { port } = await ctx.serve({ servedir: out, port: 5181 });
  console.log(`serving http://localhost:${port}`);
} else {
  await build(opts);
}
