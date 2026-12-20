import { toHast, tokenizerFor } from "@quartz-community/opal";
import type { Element, ElementContent, Text } from "hast";
import { handOver } from "./trees";

/** The theme name rehype-pretty-code writes to `data-theme` for Opal's tokens (no Shiki theme). */
export const OPAL_THEME = "opal";

/**
 * Per call, passed as a rehype-pretty-code `transformers` entry (which it hands to `codeToHtml`):
 * rehype-pretty-code keeps one highlighter per theme name for the whole process, so options
 * given when the highlighter is made would hold for every later plugin instance too.
 */
export interface OpalOptions {
  name: typeof OPAL_OPTIONS;
  /** Add `data-token-type` (the `--code-*` colour Obsidian gives the token) to each token. */
  tokenTypes: boolean;
  /** `"rich"`: Opal's refinements on top of Obsidian's tokens; `"obsidian"`: Obsidian's exactly. */
  tokens: "rich" | "obsidian";
}
export const OPAL_OPTIONS = "opal-options";

/**
 * Text directly in a line in a `<span>`, as Shiki gives every token: rehype-pretty-code looks for
 * highlighted characters only inside a line's elements. Only for a block that highlights
 * characters (see `HIGHLIGHTS_CHARS`): elsewhere the spans would only make the tree bigger (a
 * quarter of its elements), for every later plugin and the HTML to walk.
 */
function wrapText(nodes: ElementContent[]): ElementContent[] {
  return nodes.map((n) =>
    n.type === "text" ? { type: "element", tagName: "span", properties: {}, children: [n] } : n,
  );
}

/**
 * Whether a block's meta (without its title and caption, as rehype-pretty-code passes it) asks
 * for highlighted characters: rehype-pretty-code's own pattern for them, `/chars/` or `"chars"`.
 */
const HIGHLIGHTS_CHARS = /(["/]).*?\1/;

/** Bit flags of what a subtree's text holds. */
const HAS_LF = 1;
const HAS_CR = 2;
function scan(node: ElementContent): number {
  if (node.type === "text")
    return (node.value.includes("\n") ? HAS_LF : 0) | (node.value.includes("\r") ? HAS_CR : 0);
  if (node.type !== "element") return 0;
  let flags = 0;
  for (const child of node.children) flags |= scan(child);
  return flags;
}

/**
 * Splits highlighted hast at its line breaks: one array of nodes per line. An element that spans
 * a break (a block comment, a multi-line string) is closed at the end of the line and opened
 * again, with the same properties, at the start of the next, so every line carries its own
 * tokens. Elements left empty by a split are dropped. An element without a break inside (most
 * tokens) goes into its line as it is, not copied.
 */
export function splitLines(nodes: readonly ElementContent[]): ElementContent[][] {
  const lines: ElementContent[][] = [];
  let line: ElementContent[] = [];
  let hasCr = false;
  // the elements made for a split (the only ones a split can leave empty)
  const copies = new Set<Element>();
  // the copies of the open elements on the current line, outermost first
  let open: Element[] = [];
  const into = (): ElementContent[] => (open.length ? open[open.length - 1]!.children : line);
  const copy = (el: Element): Element => {
    const c: Element = {
      type: "element",
      tagName: el.tagName,
      properties: { ...el.properties },
      children: [],
    };
    copies.add(c);
    return c;
  };
  const lineBreak = (path: readonly Element[]) => {
    lines.push(line);
    line = [];
    open = [];
    for (const el of path) {
      const c = copy(el);
      into().push(c);
      open.push(c);
    }
  };
  const visit = (node: ElementContent, path: readonly Element[]) => {
    if (node.type === "text") {
      if (!hasCr && node.value.includes("\r")) hasCr = true;
      if (!node.value.includes("\n")) {
        into().push(node);
        return;
      }
      const parts = node.value.split("\n");
      parts.forEach((part, i) => {
        if (i > 0) lineBreak(path);
        if (part) into().push({ type: "text", value: part } satisfies Text);
      });
    } else if (node.type === "element") {
      const flags = scan(node);
      if (flags & HAS_CR) hasCr = true;
      if (!(flags & HAS_LF)) {
        into().push(node);
        return;
      }
      const c = copy(node);
      into().push(c);
      open.push(c);
      const inner = [...path, node];
      for (const child of node.children) visit(child, inner);
      open.pop();
    } else {
      into().push(node);
    }
  };
  for (const node of nodes) visit(node, []);
  lines.push(line);
  // a CRLF line ending (remark keeps it in code from a note saved on Windows) breaks the line
  // like LF: its CR goes, as with Shiki, instead of ending every line with a stray line break
  for (let i = 0; i < lines.length - 1; i++) dropTrailingCr(lines[i]!);
  // any other CR reads as LF, as an HTML parser (and so the browser) reads it
  if (hasCr) for (const l of lines) crToLf(l);
  return copies.size ? lines.map((l) => prune(l, copies)) : lines;
}

/** Every CR left in `nodes` as LF. */
function crToLf(nodes: ElementContent[]): void {
  for (const n of nodes) {
    if (n.type === "text") n.value = n.value.replaceAll("\r", "\n");
    else if (n.type === "element") crToLf(n.children);
  }
}

/** Removes a CR that ends `nodes` (the last text in them, however deeply nested). */
function dropTrailingCr(nodes: ElementContent[]): void {
  const last = nodes[nodes.length - 1];
  if (!last) return;
  if (last.type === "text") {
    if (last.value.endsWith("\r")) last.value = last.value.slice(0, -1);
    if (!last.value) nodes.pop();
  } else if (last.type === "element") {
    dropTrailingCr(last.children);
    if (!last.children.length) nodes.pop();
  }
}

/** `nodes` without the elements a split left empty (only `copies` can be). */
function prune(nodes: ElementContent[], copies: Set<Element>): ElementContent[] {
  return nodes.flatMap((n): ElementContent[] => {
    if (n.type !== "element" || !copies.has(n)) return [n];
    n.children = prune(n.children, copies);
    return n.children.length ? [n] : [];
  });
}

/**
 * Opal (Obsidian's tokens, `@quartz-community/opal`) in the shape rehype-pretty-code expects of a
 * Shiki highlighter: `codeToHtml` gives `<pre><code>` with a `<span class="line">` per line, so
 * rehype-pretty-code adds titles, line numbers and highlighted lines and characters as it does
 * for Shiki. A language Obsidian doesn't highlight is plain text, as in Obsidian.
 */
export function opalHighlighter() {
  return {
    // rehype-pretty-code needn't collect the page's languages to load (patched, see
    // scripts/rehype-pretty-code-patch.ts): Opal has them all
    loadsNoLanguages: true,
    async loadLanguage(): Promise<void> {},
    getLoadedLanguages(): string[] {
      return [];
    },
    // only for inline code coloured as a theme scope (`{:.keyword}`): no theme, so inherited
    getTheme() {
      return { name: OPAL_THEME, settings: [] as Array<{ scope?: string[]; settings: object }> };
    },
    codeToHtml(
      code: string,
      {
        lang,
        meta,
        transformers,
      }: { lang: string; meta?: { __raw?: string }; transformers?: unknown[] },
    ): string {
      const options = transformers?.find(
        (t): t is OpalOptions => (t as OpalOptions | undefined)?.name === OPAL_OPTIONS,
      );
      const tokenTypes = options?.tokenTypes ?? true;
      const language = lang.toLowerCase();
      const tokenize = tokenizerFor(language, { tokens: options?.tokens ?? "rich" });
      const children: ElementContent[] = tokenize
        ? toHast(tokenize(code), language, { tokenTypes })
        : [{ type: "text", value: code }];
      const wrap = HIGHLIGHTS_CHARS.test(meta?.__raw ?? "");
      const lines: ElementContent[] = [];
      splitLines(children).forEach((nodes, i) => {
        if (i > 0) lines.push({ type: "text", value: "\n" });
        lines.push({
          type: "element",
          tagName: "span",
          properties: { className: ["line"] },
          children: wrap ? wrapText(nodes) : nodes,
        });
      });
      const className = tokenize ? [`language-${language}`] : undefined;
      // rehype-pretty-code parses this as a fragment: a root holding the <pre>
      return handOver({
        type: "root",
        children: [
          {
            type: "element",
            tagName: "pre",
            properties: { className },
            children: [
              { type: "element", tagName: "code", properties: { className }, children: lines },
            ],
          },
        ],
      });
    },
  };
}
