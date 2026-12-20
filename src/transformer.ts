import rehypePrettyCode from "rehype-pretty-code";
import type { Options as CodeOptions, Theme as CodeTheme } from "rehype-pretty-code";
import type { QuartzTransformerPlugin, JSResource, CSSResource } from "@quartz-community/types";
import { tokenClassifierTransformer } from "./token-classifier";
import { rehypeDropMeta, remarkKeepMeta } from "./meta";
import { OPAL_OPTIONS, OPAL_THEME, opalHighlighter, type OpalOptions } from "./opal";
import opalStyle from "./opal-styles";
// @ts-expect-error - inline script import handled by Quartz bundler
import clipboardScript from "./scripts/clipboard.inline";
import clipboardStyle from "./styles/clipboard.scss";

interface Theme extends Record<string, CodeTheme> {
  light: CodeTheme;
  dark: CodeTheme;
}

export interface SyntaxHighlightingOptions {
  /**
   * `"opal"`: Obsidian's tokens and colours (`@quartz-community/opal`: Prism's tokens, coloured
   * with Obsidian's `--code-*` variables, so Obsidian themes apply). `"shiki"`: Shiki, with
   * `theme` and `keepBackground`.
   */
  engine?: "opal" | "shiki";
  /** Shiki only: the themes for light and dark mode. */
  theme?: Theme;
  keepBackground?: boolean;
  clipboard?: boolean;
  tokenClassification?: boolean;
  /**
   * Opal only. `"rich"`: Obsidian's tokens, plus Opal's for what Obsidian leaves plain in
   * TypeScript, TSX and JavaScript (types, property keys, parameters, property access), in the
   * classes Obsidian themes already colour. `"obsidian"`: exactly Obsidian's reading view.
   */
  tokens?: "rich" | "obsidian";
}

const defaultOptions: SyntaxHighlightingOptions = {
  engine: "opal",
  theme: {
    light: "github-light",
    dark: "github-dark",
  },
  keepBackground: false,
  clipboard: true,
  tokenClassification: true,
  tokens: "rich",
};

export const SyntaxHighlighting: QuartzTransformerPlugin<Partial<SyntaxHighlightingOptions>> = (
  userOpts,
) => {
  const opts = { ...defaultOptions, ...userOpts };
  const { clipboard, tokenClassification, engine, tokens, ...codeOpts } = opts;
  const opal = engine !== "shiki";

  let rehypeOpts: CodeOptions;
  if (opal) {
    // rehype-pretty-code builds the figure, titles, line numbers and highlights; Opal highlights.
    // One theme name (no space), so Quartz's Shiki colour rules (`code[data-theme*=" "]`) don't
    // apply; Opal's stylesheet colours the tokens.
    // Opal's own options travel with each call (see OpalOptions). rehype-pretty-code's other
    // options (defaultLang, grid, …) apply as with Shiki; theme and keepBackground are Shiki's.
    const options: OpalOptions = {
      name: OPAL_OPTIONS,
      tokenTypes: tokenClassification ?? true,
      tokens: tokens ?? "rich",
    };
    const {
      theme: _theme,
      keepBackground: _keepBackground,
      ...prettyOpts
    } = codeOpts as CodeOptions;
    rehypeOpts = {
      ...prettyOpts,
      theme: OPAL_THEME as unknown as CodeOptions["theme"],
      keepBackground: false,
      getHighlighter: (() =>
        Promise.resolve(opalHighlighter())) as unknown as CodeOptions["getHighlighter"],
      transformers: [
        ...(prettyOpts.transformers ?? []),
        options as unknown as NonNullable<CodeOptions["transformers"]>[number],
      ],
    };
  } else {
    rehypeOpts = { ...(codeOpts as CodeOptions) };
    if (tokenClassification) {
      rehypeOpts.transformers = [...(rehypeOpts.transformers ?? []), tokenClassifierTransformer()];
    }
  }

  return {
    name: "SyntaxHighlighting",
    // titles and highlights don't depend on the plugin order (see src/meta.ts)
    markdownPlugins() {
      return [remarkKeepMeta];
    },
    htmlPlugins() {
      return [[rehypePrettyCode, rehypeOpts], rehypeDropMeta];
    },
    externalResources() {
      const js: JSResource[] = [];
      const css: CSSResource[] = [];

      if (opal) {
        // Obsidian's token colours (`--code-*`), in Quartz's base layer so themes' rules win
        css.push({ content: `@layer quartz-base {\n${opalStyle}\n}`, inline: true });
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
