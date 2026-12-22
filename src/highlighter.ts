import {
  compileTheme,
  loadLanguages,
  scopeTokenizerFor,
  type TextmateTheme,
  type Theme,
} from "fire-opal";
import type { Element, ElementContent, Properties } from "hast";
import { loadNamedTheme, type ThemeOption } from "./themes";
import { tokenTypeOf } from "./token-types";
import { handOver } from "./trees";

/**
 * Per call, passed as a rehype-pretty-code `transformers` entry (which it hands to `codeToHtml`):
 * rehype-pretty-code keeps one highlighter per theme for the whole process, so options given when
 * the highlighter is made would hold for every later plugin instance too.
 */
export interface HighlightOptions {
  name: typeof HIGHLIGHT_OPTIONS;
  /** Add `data-token-type` (the `--code-*` colour Obsidian gives the token) to each token. */
  tokenTypes: boolean;
}
export const HIGHLIGHT_OPTIONS = "fire-opal-options";

/** What rehype-pretty-code passes `codeToHtml` (Shiki's options). */
interface CodeOptions {
  lang: string;
  theme?: ThemeOption | null;
  themes?: Record<string, ThemeOption>;
  transformers?: unknown[];
}

export interface Named {
  /** The theme's key in `themes` (`light`, `dark`); undefined for a single theme. */
  key: string | undefined;
  name: string | undefined;
  theme: Theme;
}

interface Piece {
  content: string;
  /** The token's style attribute. */
  style: string;
  type: string | undefined;
  /** Underlined or struck through in a theme: its whitespace is kept to itself (as Shiki does). */
  decorated: boolean;
}

const FONT = [
  ["font-style", 1, "italic"],
  ["font-weight", 2, "bold"],
] as const;

function decoration(fontStyle: number): string | undefined {
  if (fontStyle <= 0 || !(fontStyle & 12)) return undefined;
  return [fontStyle & 4 ? "underline" : "", fontStyle & 8 ? "line-through" : ""]
    .filter(Boolean)
    .join(" ");
}

/** A font style as properties (`font-style:italic`, …), as Shiki writes one theme's. */
function fontProperties(fontStyle: number, parts: string[]): void {
  for (const [prop, bit, value] of FONT)
    if (fontStyle > 0 && fontStyle & bit) parts.push(`${prop}:${value}`);
  const d = decoration(fontStyle);
  if (d) parts.push(`text-decoration:${d}`);
}

/**
 * A token's style, as Shiki writes it: one theme's colour as `color` (and its font style), or with
 * several themes each theme's as CSS variables (`--shiki-light`, `--shiki-dark-font-style`, …).
 * The same theme in every mode (the `theme` option's one theme) has its colour as variables too,
 * so that the stylesheets for several themes colour it, but its font style as properties: nothing
 * applies Shiki's font style variables.
 */
function tokenStyle(themes: Named[], styles: Array<{ color: string; fontStyle: number }>): string {
  const parts: string[] = [];
  if (themes.length === 1 && themes[0]!.key === undefined) {
    parts.push(`color:${styles[0]!.color}`);
    fontProperties(styles[0]!.fontStyle, parts);
    return parts.join(";");
  }
  themes.forEach((t, i) => parts.push(`--shiki-${t.key}:${styles[i]!.color}`));
  if (themes.every((t) => t.theme === themes[0]!.theme)) {
    fontProperties(styles[0]!.fontStyle, parts);
    return parts.join(";");
  }
  for (const [prop, bit, value] of FONT)
    if (styles.some((s) => s.fontStyle > 0 && s.fontStyle & bit))
      themes.forEach((t, i) => {
        const f = styles[i]!.fontStyle;
        parts.push(`--shiki-${t.key}-${prop}:${f > 0 && f & bit ? value : "inherit"}`);
      });
  if (styles.some((s) => decoration(s.fontStyle)))
    themes.forEach((t, i) =>
      parts.push(
        `--shiki-${t.key}-text-decoration:${decoration(styles[i]!.fontStyle) ?? "inherit"}`,
      ),
    );
  return parts.join(";");
}

/** The `<pre>`'s class and style, as Shiki writes them. */
function preProperties(themes: Named[]): Properties {
  const names = themes.flatMap((t) => (t.name ? [t.name] : []));
  if (themes.length === 1 && themes[0]!.key === undefined) {
    const { theme } = themes[0]!;
    return {
      className: ["shiki", ...names],
      style: `background-color:${theme.background};color:${theme.foreground}`,
      tabIndex: 0,
    };
  }
  return {
    className: ["shiki", "shiki-themes", ...names],
    style: [
      ...themes.map((t) => `--shiki-${t.key}:${t.theme.foreground}`),
      ...themes.map((t) => `--shiki-${t.key}-bg:${t.theme.background}`),
    ].join(";"),
    tabIndex: 0,
  };
}

/**
 * Highlights `code` into Shiki's tree: `<pre class="shiki"><code>`, a `<span class="line">` per
 * line and a styled `<span>` per token. Neighbours with the same style in every theme (and the
 * same token type) are one token, and whitespace goes with the token after it, as with Shiki.
 * A language Fire Opal doesn't know is plain text (see `plain`).
 */
export function highlight(
  code: string,
  language: string,
  themes: Named[],
  tokenTypes: boolean,
): Element {
  // CRLF (remark keeps it in code from a note saved on Windows) and a lone CR break lines as LF
  if (code.includes("\r")) code = code.replace(/\r\n?/g, "\n");
  const tokenize = scopeTokenizerFor(language);
  if (!tokenize) return plain(code, themes);
  const tokens = tokenize(code);

  const lines: Piece[][] = [[]];
  const styleOf = new Map<string, { style: string; decorated: boolean }>();
  for (const tok of tokens) {
    let s = styleOf.get(tok.scopes);
    if (!s) {
      const styles = themes.map((t) => t.theme.resolve(tok.scopes));
      s = {
        style: tokenStyle(themes, styles),
        decorated: styles.some((x) => decoration(x.fontStyle) !== undefined),
      };
      styleOf.set(tok.scopes, s);
    }
    const type = tokenTypes ? tokenTypeOf(tok.scopes) : undefined;
    tok.content.split("\n").forEach((part, i) => {
      if (i > 0) lines.push([]);
      if (!part) return;
      const line = lines[lines.length - 1]!;
      const last = line[line.length - 1];
      if (last && last.style === s.style && last.type === type) last.content += part;
      else line.push({ content: part, style: s.style, type, decorated: s.decorated });
    });
  }

  const children: ElementContent[] = [];
  lines.forEach((pieces, i) => {
    if (i > 0) children.push({ type: "text", value: "\n" });
    const spans: Element[] = [];
    let carry = "";
    pieces.forEach((p, j) => {
      // whitespace before a token is part of it (Shiki's mergeWhitespaceTokens), but for an
      // underlined or struck-through token: then it is a plain span of its own
      if (!p.decorated && j < pieces.length - 1 && !p.content.trim()) {
        carry += p.content;
        return;
      }
      if (carry && p.decorated) {
        spans.push(span({}, carry));
        carry = "";
      }
      const properties: Properties = { style: p.style };
      if (p.type) properties.dataTokenType = p.type;
      spans.push(span(properties, carry + p.content));
      carry = "";
    });
    children.push({
      type: "element",
      tagName: "span",
      properties: { className: ["line"] },
      children: spans,
    });
  });

  return {
    type: "element",
    tagName: "pre",
    properties: preProperties(themes),
    children: [{ type: "element", tagName: "code", properties: {}, children }],
  };
}

function span(properties: Properties, value: string): Element {
  return { type: "element", tagName: "span", properties, children: [{ type: "text", value }] };
}

/**
 * Code in a language Fire Opal doesn't know (`dataview`, `text`): a `<span>` per line, unstyled, as
 * Shiki's `plaintext` was (it takes the page's text colour).
 */
function plain(code: string, themes: Named[]): Element {
  const children: ElementContent[] = [];
  code.split("\n").forEach((line, i) => {
    if (i > 0) children.push({ type: "text", value: "\n" });
    children.push({
      type: "element",
      tagName: "span",
      properties: { className: ["line"] },
      children: line
        ? [
            {
              type: "element",
              tagName: "span",
              properties: {},
              children: [{ type: "text", value: line }],
            },
          ]
        : [],
    });
  });
  return {
    type: "element",
    tagName: "pre",
    properties: preProperties(themes),
    children: [{ type: "element", tagName: "code", properties: {}, children }],
  };
}

/**
 * Fire Opal in the shape rehype-pretty-code expects of a Shiki highlighter, so it adds titles,
 * captions, line numbers and highlighted lines and characters as it does for Shiki.
 * `themeOptions`: the themes rehype-pretty-code was given (names are loaded here).
 */
export async function fireOpalHighlighter({ themes: themeOptions }: { themes: ThemeOption[] }) {
  // every theme's JSON by name (`data-theme` names a theme by its option or its JSON's `name`)
  const byName = new Map<string, TextmateTheme>();
  await Promise.all(
    themeOptions.map(async (t) => {
      if (typeof t === "string") byName.set(t, await loadNamedTheme(t));
      else if (t.name) byName.set(t.name, t);
    }),
  );
  const compiled = (t: ThemeOption): Theme =>
    compileTheme(typeof t === "string" ? byName.get(t)! : t);

  return {
    async loadLanguage(lang: string): Promise<void> {
      await loadLanguages([lang]);
    },
    /** Only for inline code coloured as a theme scope (`{:.keyword}`). */
    getTheme(name: string) {
      const theme = byName.get(name);
      return {
        name,
        settings: (theme?.settings ?? theme?.tokenColors ?? []) as Array<{
          scope?: string | string[];
          settings: { foreground?: string };
        }>,
      };
    },
    codeToHtml(code: string, { lang, theme, themes, transformers }: CodeOptions): string {
      const options = transformers?.find(
        (t): t is HighlightOptions =>
          (t as HighlightOptions | undefined)?.name === HIGHLIGHT_OPTIONS,
      );
      const named: Named[] = themes
        ? Object.entries(themes).map(([key, t]) => ({
            key,
            name: typeof t === "string" ? t : t.name,
            theme: compiled(t),
          }))
        : [
            {
              key: undefined,
              name: typeof theme === "string" ? theme : (theme?.name ?? undefined),
              theme: compiled(theme!),
            },
          ];
      const pre = highlight(code, lang.toLowerCase(), named, options?.tokenTypes ?? true);
      // rehype-pretty-code parses this as a fragment: a root holding the <pre>
      return handOver({ type: "root", children: [pre] });
    },
  };
}
