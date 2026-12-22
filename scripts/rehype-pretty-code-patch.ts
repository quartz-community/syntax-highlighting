// Build-time changes to rehype-pretty-code (bundled into the plugin), applied by tsup.config.ts
// to the bundle and by vitest.config.ts to the tests, so both run the same code.
//
// 1. Trees instead of HTML: rehype-pretty-code takes a highlighter's output as an HTML string and
//    parses it (`hastParser.parse(highlighter.codeToHtml(…))`). Fire Opal's highlighter builds that
//    output as a tree already, so the round trip (rendering it to a string, parsing it back with
//    parse5) would be most of the plugin's time. The parser is wrapped: given a key that
//    `codeToHtml` registered (see src/trees.ts), it returns that tree instead of parsing. Any other
//    string parses as before.
// 2. No Shiki: rehype-pretty-code imports Shiki only for its default highlighter, which the plugin
//    always replaces (`getHighlighter`). That import becomes a function that throws, so Shiki is
//    neither bundled nor needed.
// 3. hast property names: rehype-pretty-code sets its attributes under their HTML names
//    (`properties["data-language"]`), where hast uses camelCase (`dataLanguage`). A plugin that
//    re-parses the page later (rehype-raw, in Obsidian Flavored Markdown) used to normalize them,
//    so plugins check the camelCase names (bases-page: `dataLanguage`); run after such a plugin,
//    the HTML names went through and those checks failed. Every "data-…" string in
//    rehype-pretty-code is such a property name; each becomes its camelCase form (the HTML is
//    the same).
// 4. Say why code isn't highlighted: rehype-pretty-code loads each language with
//    `Promise.allSettled` and, when highlighting a block fails, highlights it as plain text, both
//    without a word, so a language that failed to load gave uncoloured code silently. Each
//    language that fails is reported once, with the error. (A language Fire Opal doesn't know is
//    no failure: it is plain text, as in Obsidian.)
//
// Each replacement must apply exactly once: a rehype-pretty-code whose code no longer matches fails
// the build instead of silently going slow.

/** The global registry of trees by key (src/trees.ts reads the same symbol). */
export const TREES_SYMBOL = "quartz.syntax-highlighting.trees";

const PARSER = "var hastParser = unified().use(rehypeParse, { fragment: true });";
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

/** Code added to rehype-pretty-code by change 4: one warning per language that fails. */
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

/**
 * Every `hastParser.parse(…)` in rehype-pretty-code parses `highlighter.codeToHtml(…)`, which
 * Fire Opal's highlighter answers with a registered tree's key: so the bundle never parses HTML
 * (tsup.config.ts leaves rehype-parse out). A rehype-pretty-code that parses anything else fails
 * the build.
 */
function checkParsesOnlyCodeToHtml(source: string): void {
  const all = source.match(/hastParser\.parse\(/g)?.length ?? 0;
  const ofHighlighter =
    source.match(/hastParser\.parse\(\s*highlighter\.codeToHtml\(/g)?.length ?? 0;
  if (all === 0 || all !== ofHighlighter)
    throw new Error(
      `rehype-pretty-code patch: ${all - ofHighlighter} of ${all} hastParser.parse calls parse something other than highlighter.codeToHtml (update scripts/rehype-pretty-code-patch.ts and tsup.config.ts for this version)`,
    );
}

export function patchRehypePrettyCode(source: string): string {
  checkParsesOnlyCodeToHtml(source);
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
    `const getSingletonHighlighter = () => {
  throw new Error("syntax-highlighting: rehype-pretty-code needs a getHighlighter");
};`,
  );
  // 4. a language that fails to load, or a block highlighted as plain text instead, is reported
  out = replaceOnceMatching(out, LOAD_LANGUAGE, () => "__quartzLoadLanguage(highlighter, lang)");
  out = replaceOnceMatching(
    out,
    PLAINTEXT_FALLBACK,
    (m) =>
      `} catch (__quartzError) {\n${m[1]}__quartzWarnUnhighlighted(lang, __quartzError);\n` +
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
