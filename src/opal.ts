import { toHast, tokenizerFor } from "@quartz-community/opal";
import type { Element, ElementContent, Text } from "hast";
import { toHtml } from "hast-util-to-html";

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
}
export const OPAL_OPTIONS = "opal-options";

/** Text directly in a line in a `<span>`, as Shiki gives every token: rehype-pretty-code looks
 * for highlighted characters only inside a line's elements. */
function wrapText(nodes: ElementContent[]): ElementContent[] {
  return nodes.map((n) =>
    n.type === "text" ? { type: "element", tagName: "span", properties: {}, children: [n] } : n,
  );
}

/**
 * Splits highlighted hast at its line breaks: one array of nodes per line. An element that spans
 * a break (a block comment, a multi-line string) is closed at the end of the line and opened
 * again, with the same properties, at the start of the next, so every line carries its own
 * tokens. Elements left empty by a split are dropped.
 */
export function splitLines(nodes: readonly ElementContent[]): ElementContent[][] {
  const lines: ElementContent[][] = [];
  let line: ElementContent[] = [];
  // the copies of the open elements on the current line, outermost first
  let open: Element[] = [];
  const into = (): ElementContent[] => (open.length ? open[open.length - 1]!.children : line);
  const copy = (el: Element): Element => ({
    type: "element",
    tagName: el.tagName,
    properties: { ...el.properties },
    children: [],
  });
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
      const parts = node.value.split("\n");
      parts.forEach((part, i) => {
        if (i > 0) lineBreak(path);
        if (part) into().push({ type: "text", value: part } satisfies Text);
      });
    } else if (node.type === "element") {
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
  return lines.map(prune);
}

/** `nodes` without the elements a split left empty. */
function prune(nodes: ElementContent[]): ElementContent[] {
  return nodes.flatMap((n): ElementContent[] => {
    if (n.type !== "element") return [n];
    n.children = prune(n.children);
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
      { lang, transformers }: { lang: string; transformers?: unknown[] },
    ): string {
      const options = transformers?.find(
        (t): t is OpalOptions => (t as OpalOptions | undefined)?.name === OPAL_OPTIONS,
      );
      const tokenTypes = options?.tokenTypes ?? true;
      const language = lang.toLowerCase();
      const tokenize = tokenizerFor(language);
      const children: ElementContent[] = tokenize
        ? toHast(tokenize(code), language, { tokenTypes })
        : [{ type: "text", value: code }];
      const lines: ElementContent[] = [];
      splitLines(children).forEach((nodes, i) => {
        if (i > 0) lines.push({ type: "text", value: "\n" });
        lines.push({
          type: "element",
          tagName: "span",
          properties: { className: ["line"] },
          children: wrapText(nodes),
        });
      });
      const className = tokenize ? [`language-${language}`] : undefined;
      return toHtml({
        type: "element",
        tagName: "pre",
        properties: { className },
        children: [
          { type: "element", tagName: "code", properties: { className }, children: lines },
        ],
      });
    },
  };
}
