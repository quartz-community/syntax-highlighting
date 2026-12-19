// Build-time changes to rehype-pretty-code (bundled into the plugin), applied by tsup.config.ts
// to the bundle and by vitest.config.ts to the tests, so both run the same code.
//
// 1. Trees instead of HTML: rehype-pretty-code takes a highlighter's output as an HTML string and
//    parses it (`hastParser.parse(highlighter.codeToHtml(…))`). Opal builds that output as a tree
//    already, so the round trip (rendering it to a string, parsing it back with parse5) was ~40%
//    of the plugin's time. The parser is wrapped: given a key that Opal's `codeToHtml` registered
//    (see src/trees.ts), it returns that tree instead of parsing. Any other string parses as before.
// 2. Shiki on first use: rehype-pretty-code imports Shiki only for its default highlighter. That
//    import is replaced by a function that loads Shiki when called, so a site highlighting with
//    Opal never runs (or compiles) Shiki's code.
//
// 3. hast property names: rehype-pretty-code sets its attributes under their HTML names
//    (`properties["data-language"]`), where hast uses camelCase (`dataLanguage`). A plugin that
//    re-parses the page later (rehype-raw, in Obsidian Flavored Markdown) used to normalize them,
//    so plugins check the camelCase names (bases-page: `dataLanguage`); run after such a plugin,
//    the HTML names went through and those checks failed. Every "data-…" string in
//    rehype-pretty-code is such a property name; each becomes its camelCase form (the HTML is
//    the same).
//
// 4. No language walk for Opal: before highlighting, rehype-pretty-code walks the whole page to
//    collect the languages to load into Shiki. Opal loads none (its highlighter says so with
//    `loadsNoLanguages`), so that walk is skipped for it; Shiki still gets it.
//
// 5. Say why code isn't highlighted: rehype-pretty-code loads each language with
//    `Promise.allSettled` and, when highlighting a block fails, highlights it as plain text, both
//    without a word, so a language that failed to load (or a name Shiki doesn't know) silently
//    gave uncoloured code. Each language that fails is reported once, with the error.
//
// Each replacement must apply exactly once: a rehype-pretty-code whose code no longer matches fails
// the build instead of silently going slow.

/** The global registry of trees by key (src/trees.ts reads the same symbol). */
export const TREES_SYMBOL = "quartz.syntax-highlighting.trees";

const PARSER = "var hastParser = unified().use(rehypeParse, { fragment: true });";
const LANGUAGE_WALK =
  'if (!highlighter) return;\n    visit(tree, "element", (element, _, parent) => {';
const SHIKI_IMPORT = "import { getSingletonHighlighter } from 'shiki';";

function replaceOnce(source: string, find: string, replacement: string): string {
  const at = source.indexOf(find);
  if (at < 0 || source.indexOf(find, at + 1) >= 0) {
    throw new Error(
      `rehype-pretty-code patch: expected exactly one ${JSON.stringify(find)} (update scripts/rehype-pretty-code-patch.ts for this version)`,
    );
  }
  return source.slice(0, at) + replacement + source.slice(at + find.length);
}

const LOAD_LANGUAGE = /highlighter\.loadLanguage\(\s*lang\s*\)/;
const PLAINTEXT_FALLBACK =
  /\} catch \{\n(\s*)codeTree = hastParser\.parse\(\n\s*highlighter\.codeToHtml\(\n\s*strippedValue,\n\s*getOptions\("plaintext", meta\)/;

/** Code added to rehype-pretty-code by change 5: one warning per language that fails. */
const LANGUAGE_WARNINGS = `
const __quartzUnhighlighted = new Set();
function __quartzWarnUnhighlighted(lang, error) {
  if (__quartzUnhighlighted.has(lang)) return;
  __quartzUnhighlighted.add(lang);
  const reason = error instanceof Error ? error.message : String(error);
  console.warn(\`[syntax-highlighting] "\${lang}" code is shown without highlighting: \${reason}\`);
}
function __quartzLoadLanguage(highlighter, lang) {
  return Promise.resolve(highlighter.loadLanguage(lang)).catch((error) => {
    __quartzWarnUnhighlighted(lang, error);
    throw error;
  });
}
`;

/** Replaces the one match of `pattern`, or fails (see `replaceOnce`). */
function replaceOnceMatching(
  source: string,
  pattern: RegExp,
  replace: (match: RegExpExecArray) => string,
): string {
  const global = new RegExp(pattern.source, "g");
  const matches = [...source.matchAll(global)];
  if (matches.length !== 1) {
    throw new Error(
      `rehype-pretty-code patch: expected exactly one match of ${pattern} (update scripts/rehype-pretty-code-patch.ts for this version)`,
    );
  }
  const match = pattern.exec(source)!;
  return (
    source.slice(0, match.index) + replace(match) + source.slice(match.index + match[0].length)
  );
}

export function patchRehypePrettyCode(source: string): string {
  let out = replaceOnce(
    source,
    PARSER,
    `var hastParser = ((parser) => {
  const trees = (globalThis[Symbol.for(${JSON.stringify(TREES_SYMBOL)})] ??= new Map());
  return {
    parse(value) {
      const tree = trees.get(value);
      if (tree === undefined) return parser.parse(value);
      trees.delete(value);
      return tree;
    },
  };
})(unified().use(rehypeParse, { fragment: true }));`,
  );
  out = replaceOnce(
    out,
    SHIKI_IMPORT,
    `const getSingletonHighlighter = (...args) =>
  import("shiki").then((shiki) => shiki.getSingletonHighlighter(...args));`,
  );
  out = replaceOnce(
    out,
    LANGUAGE_WALK,
    'if (!highlighter) return;\n    if (!highlighter.loadsNoLanguages) visit(tree, "element", (element, _, parent) => {',
  );
  // 5. a language that fails to load, or a block highlighted as plain text instead, is reported
  out = replaceOnceMatching(out, LOAD_LANGUAGE, () => "__quartzLoadLanguage(highlighter, lang)");
  out = replaceOnceMatching(
    out,
    PLAINTEXT_FALLBACK,
    (m) =>
      `} catch (__quartzError) {\n${m[1]}if (!highlighter.loadsNoLanguages) __quartzWarnUnhighlighted(lang, __quartzError);\n` +
      m[0].slice("} catch {\n".length),
  );
  // (at the end: the helpers run only once the module has loaded)
  out = `${out}\n${LANGUAGE_WARNINGS}`;
  // 3. "data-line-numbers" → "dataLineNumbers" (all of them, at least one)
  let renamed = 0;
  out = out.replace(/"data-([a-z]+(?:-[a-z]+)*)"/g, (_, name: string) => {
    renamed++;
    return JSON.stringify(
      "data" + name.replace(/(?:^|-)([a-z])/g, (_m, c: string) => c.toUpperCase()),
    );
  });
  if (renamed === 0)
    throw new Error(
      "rehype-pretty-code patch: no data-* property names found (update scripts/rehype-pretty-code-patch.ts)",
    );
  return out;
}

/** Whether a module path is rehype-pretty-code's bundle. */
export const isRehypePrettyCode = (path: string): boolean =>
  /[\\/]rehype-pretty-code[\\/]dist[\\/]index\.js$/.test(path);
