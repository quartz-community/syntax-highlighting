import { isMainThread } from "node:worker_threads";
import rehypePrettyCode from "rehype-pretty-code";
import type { Options as CodeOptions } from "rehype-pretty-code";
import type { Root } from "hast";
import type { QuartzTransformerPlugin, JSResource, CSSResource } from "@quartz-community/types";
import { fireOpalHighlighter, HIGHLIGHT_OPTIONS, type HighlightOptions } from "./highlighter";
import { rehypeDropMeta, remarkKeepMeta } from "./meta";
import { loadEmbeddedLanguages } from "./embedded";
import type { TextmateTheme } from "fire-opal";
import type { ThemeOption } from "./themes";
import { tokenTypeStyles } from "./token-types";
// @ts-expect-error - inline script import handled by Quartz bundler
import clipboardScript from "./scripts/clipboard.inline";
import clipboardStyle from "./styles/clipboard.scss";

/** Themes by mode: `light` and `dark` switch with Quartz's colour mode. */
export interface Themes extends Record<string, ThemeOption> {
  light: ThemeOption;
  dark: ThemeOption;
}

export interface SyntaxHighlightingOptions {
  /**
   * The themes for light and dark mode: Shiki's theme names (`github-light`, `nord`, …) or VS Code
   * / Shiki theme JSON. One theme (not by mode) is used in both modes, as `{ light: t, dark: t }`
   * (so an Obsidian theme's code colours apply to it too).
   */
  theme?: Themes | ThemeOption;
  /** Keep the theme's background colour on code blocks. */
  keepBackground?: boolean;
  /** A button that copies a code block. */
  clipboard?: boolean;
  /**
   * Adds `data-token-type` (keyword, string, comment, …, named after Obsidian's `--code-*`
   * colours) to each token, coloured with those variables when they are set (Quartz Themes) and
   * with the theme's colours otherwise.
   */
  tokenClassification?: boolean;
}

const defaultOptions: SyntaxHighlightingOptions = {
  theme: {
    light: "github-light",
    dark: "github-dark",
  },
  keepBackground: false,
  clipboard: true,
  tokenClassification: true,
};

/** Options earlier versions had, ignored (with a warning) so an old config still builds. */
const REMOVED = ["engine", "tokens"] as const;
/** What was warned about already, once per build (each of Quartz's worker threads makes the plugin). */
const warned = new Set<string>();

function warnOnce(key: string, message: string): void {
  if (warned.has(key) || !isMainThread) return;
  warned.add(key);
  console.warn(`[syntax-highlighting] ${message}`);
}

/**
 * The themes by mode, as rehype-pretty-code takes them. One theme is the same theme in both modes,
 * so it is written as a pair is (`--shiki-light` / `--shiki-dark` per token, `data-theme` with a
 * space): Quartz's and Obsidian themes' code colours apply to it as to a pair. A theme's JSON
 * without a `name` gets one: rehype-pretty-code names themes in `data-theme`.
 */
function byMode(theme: Themes | ThemeOption): Themes {
  if (typeof theme === "string") return { light: theme, dark: theme };
  if (theme.settings || theme.tokenColors) {
    const one = json(theme as TextmateTheme, "custom");
    return { light: one, dark: one };
  }
  const themes = { ...(theme as Themes) };
  for (const [key, t] of Object.entries(themes))
    if (typeof t !== "string") themes[key] = json(t, `custom-${key}`);
  return themes;
}

/**
 * A theme's JSON as rehype-pretty-code takes it: with a `name`, and with `tokenColors` (by which it
 * tells one theme from themes by mode) also for a Shiki theme that has only `settings`.
 */
function json(theme: TextmateTheme, name: string): TextmateTheme {
  if (theme.name && theme.tokenColors) return theme;
  return { ...theme, name: theme.name ?? name, tokenColors: theme.tokenColors ?? theme.settings };
}

/**
 * rehype-pretty-code, after loading the languages of code embedded in Markdown blocks (see
 * src/embedded.ts): rehype-pretty-code loads only the blocks' own languages.
 */
function rehypeHighlight(options: CodeOptions) {
  // (rehype-pretty-code's transformer is async and takes only the tree)
  const highlight = rehypePrettyCode(options) as unknown as (tree: Root) => Promise<void>;
  return async (tree: Root) => {
    await loadEmbeddedLanguages(tree);
    return highlight(tree);
  };
}

export const SyntaxHighlighting: QuartzTransformerPlugin<Partial<SyntaxHighlightingOptions>> = (
  userOpts,
) => {
  const opts: Record<string, unknown> & SyntaxHighlightingOptions = {
    ...defaultOptions,
    ...userOpts,
  };
  for (const option of REMOVED) {
    if (!(option in opts)) continue;
    warnOnce(
      option,
      `the "${option}" option was removed in 3.0 (code is highlighted with Fire Opal, in the colours of \`theme\`); remove it from the plugin's options`,
    );
    delete opts[option];
  }
  const { clipboard, tokenClassification, theme, ...prettyOpts } = opts;
  const tokenTypes = tokenClassification ?? true;
  // rehype-pretty-code hands its `transformers` (Shiki transformers) to the highlighter, and Fire
  // Opal's runs none of them
  const { transformers, ...otherOpts } = prettyOpts as CodeOptions;
  if (transformers?.length)
    warnOnce(
      "transformers",
      "the `transformers` option (Shiki transformers) is ignored since 3.0: code is highlighted with Fire Opal, which doesn't run them; remove it from the plugin's options",
    );

  // rehype-pretty-code builds the figure, titles, captions, line numbers and highlights; Fire Opal
  // highlights. Its options travel with each call (see HighlightOptions); rehype-pretty-code's
  // other options (defaultLang, grid, …) apply as they are.
  const options: HighlightOptions = { name: HIGHLIGHT_OPTIONS, tokenTypes };
  const rehypeOpts: CodeOptions = {
    ...otherOpts,
    theme: byMode(theme ?? defaultOptions.theme!) as CodeOptions["theme"],
    getHighlighter: fireOpalHighlighter as unknown as CodeOptions["getHighlighter"],
    transformers: [options as unknown as NonNullable<CodeOptions["transformers"]>[number]],
  };

  return {
    name: "SyntaxHighlighting",
    // titles and highlights don't depend on the plugin order (see src/meta.ts)
    markdownPlugins() {
      return [remarkKeepMeta];
    },
    htmlPlugins() {
      return [[rehypeHighlight, rehypeOpts], rehypeDropMeta];
    },
    externalResources() {
      const js: JSResource[] = [];
      const css: CSSResource[] = [];

      if (tokenTypes) {
        // Obsidian's --code-* colours where they are set, the theme's otherwise; in Quartz's base
        // layer, so themes' rules win
        css.push({ content: `@layer quartz-base {\n${tokenTypeStyles()}\n}`, inline: true });
      }

      if (clipboard) {
        js.push({
          script: clipboardScript,
          loadTime: "afterDOMReady",
          contentType: "inline",
        });

        css.push({
          // In Quartz's base layer, so themes (e.g. @quartz-themes/core's `obsidian` layer)
          // can restyle the button.
          content: `@layer quartz-base {\n${clipboardStyle}\n}`,
          inline: true,
        });
      }

      return { js, css };
    },
  };
};
