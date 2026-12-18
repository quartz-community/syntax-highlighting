import { defineConfig } from "tsup";
import type { Plugin } from "esbuild";
import path from "path";
import { isRehypePrettyCode, patchRehypePrettyCode } from "./scripts/rehype-pretty-code-patch";

const inlineScriptPlugin: Plugin = {
  name: "inline-script-loader",
  setup(parentBuild) {
    const absWorkingDir = parentBuild.initialOptions.absWorkingDir ?? process.cwd();

    parentBuild.onLoad({ filter: /\.scss$/ }, async (args) => {
      const sass = await import("sass");
      const result = sass.compile(args.path);
      return { contents: result.css, loader: "text" };
    });

    // rehype-pretty-code takes Opal's trees without HTML, and loads Shiki only when it highlights
    // with it (scripts/rehype-pretty-code-patch.ts)
    parentBuild.onLoad(
      { filter: /[\\/]rehype-pretty-code[\\/]dist[\\/]index\.js$/ },
      async (args) => {
        if (!isRehypePrettyCode(args.path)) return undefined;
        const fs = await import("fs");
        const source = await fs.promises.readFile(args.path, "utf8");
        return {
          contents: patchRehypePrettyCode(source),
          loader: "js",
          resolveDir: path.dirname(args.path),
        };
      },
    );

    // src/opal-styles.ts reads Opal's stylesheet at run time; the bundle gets its text instead
    parentBuild.onLoad({ filter: /[\\/]src[\\/]opal-styles\.ts$/ }, async (args) => {
      const fs = await import("fs");
      const { createRequire } = await import("module");
      const file = createRequire(args.path).resolve("@quartz-community/opal/styles.css");
      const css = await fs.promises.readFile(file, "utf8");
      return { contents: `export default ${JSON.stringify(css)};`, loader: "js" };
    });

    parentBuild.onLoad({ filter: /\.inline\.ts$/ }, async (args) => {
      const esbuild = await import("esbuild");
      const fs = await import("fs");
      let text = await fs.promises.readFile(args.path, "utf8");
      text = text.replace(/^export default /gm, "");
      text = text.replace(/^export /gm, "");

      const resolveDir = path.dirname(args.path);
      const sourcefile = path.relative(absWorkingDir, args.path);

      const result = await esbuild.build({
        stdin: { contents: text, loader: "ts", resolveDir, sourcefile },
        write: false,
        bundle: true,
        minify: true,
        platform: "browser",
        format: "esm",
        target: "es2020",
        sourcemap: false,
        external: ["http://*", "https://*"],
      });

      const js = result.outputFiles?.[0]?.text;
      if (!js) throw new Error(`inline-script-loader: no JS output for ${args.path}`);

      return { contents: js, loader: "text" };
    });
  },
};

const SINGLETON_EXTERNALS = [
  "preact",
  "preact/hooks",
  "preact/jsx-runtime",
  "preact/compat",
  "@jackyzha0/quartz",
  "@jackyzha0/quartz/*",
  "vfile",
  "vfile/*",
  "unified",
];

export default defineConfig({
  entry: {
    index: "src/index.ts",
  },
  format: ["esm"],
  dts: true,
  tsconfig: "tsconfig.build.json",
  sourcemap: true,
  clean: true,
  treeshake: true,
  target: "es2022",
  // Shiki in a chunk of its own, loaded only for engine: shiki (rehype-pretty-code imports it
  // lazily, see scripts/rehype-pretty-code-patch.ts): the main file is what every thread parses
  splitting: true,
  noExternal: [/.*/],
  external: SINGLETON_EXTERNALS,
  // tsup checks noExternal before external, so `noExternal: [/.*/]` bundled these too
  esbuildOptions(options) {
    options.external = SINGLETON_EXTERNALS;
  },
  outDir: "dist",
  platform: "node",
  esbuildPlugins: [inlineScriptPlugin],
});
