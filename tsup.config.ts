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

    // rehype-pretty-code takes Fire Opal's trees without HTML, and never imports Shiki
    // (scripts/rehype-pretty-code-patch.ts)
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

/**
 * HTML in and out, which the bundle never runs: Fire Opal's highlighter hands rehype-pretty-code
 * its trees (src/trees.ts), not HTML. `hast-util-to-html` renders a tree only when the registry of
 * trees is missing, and the patched rehype-pretty-code makes it when it loads, before it can
 * highlight; `rehype-parse` (parse5) parses only what isn't a registered tree, and the patch checks
 * that rehype-pretty-code parses nothing but `codeToHtml`'s output, which is always one
 * (scripts/rehype-pretty-code-patch.ts). Both are stubs that fail loudly, which keeps about 450 KB
 * (parse5, its entities, hast-util-to-html) out of the bundle. The tests run the real modules, and
 * compare the tree path with the HTML one (test/trees.test.ts).
 */
const UNREACHABLE: Record<string, string> = {
  "hast-util-to-html": `export function toHtml() {
  throw new Error("syntax-highlighting: hast-util-to-html isn't bundled (code trees reach rehype-pretty-code without HTML)");
}`,
  "rehype-parse": `export default function rehypeParse() {
  this.parser = () => {
    throw new Error("syntax-highlighting: rehype-parse isn't bundled (code trees reach rehype-pretty-code without HTML)");
  };
}`,
};

const unreachablePlugin: Plugin = {
  name: "unreachable-html",
  setup(build) {
    const filter = new RegExp(`^(?:${Object.keys(UNREACHABLE).join("|")})$`);
    build.onResolve({ filter }, (args) => ({ path: args.path, namespace: "unreachable-html" }));
    build.onLoad({ filter: /.*/, namespace: "unreachable-html" }, (args) => ({
      contents: UNREACHABLE[args.path],
      loader: "js",
    }));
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
  // each Shiki theme (shiki/themes) and Fire Opal grammar in a chunk of its own, loaded when used:
  // the main file is what every thread parses
  splitting: true,
  noExternal: [/.*/],
  external: SINGLETON_EXTERNALS,
  // tsup checks noExternal before external, so `noExternal: [/.*/]` bundled these too
  esbuildOptions(options) {
    options.external = SINGLETON_EXTERNALS;
  },
  outDir: "dist",
  platform: "node",
  esbuildPlugins: [unreachablePlugin, inlineScriptPlugin],
});
