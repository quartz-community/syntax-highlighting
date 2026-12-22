# @quartz-community/syntax-highlighting

Adds syntax highlighting to code blocks, with an optional clipboard copy button. Code is highlighted with [Fire Opal](https://github.com/quartz-community/fire-opal), which runs [Shiki](https://shiki.style/)'s TextMate grammars (and its own) in plain JavaScript: 390 languages, Shiki's colours for any Shiki or VS Code theme, several times faster than Shiki. The default themes are GitHub light and dark, as in Quartz before 5.6.

[rehype-pretty-code](https://rehype-pretty.pages.dev/) adds titles, captions, line numbers, and highlighted lines and words.

## Installation

```bash
npx quartz plugin add @quartz-community/syntax-highlighting
```

Syntax highlighting is already in Quartz's default configuration.

## Usage

```yaml title="quartz.config.yaml"
plugins:
  - source: "@quartz-community/syntax-highlighting"
    enabled: true
    options:
      theme:
        light: github-light
        dark: github-dark
    order: 60
```

For advanced use cases, you can override in TypeScript:

```ts title="quartz.ts (override)"
import * as ExternalPlugin from "./.quartz/plugins";
import myTheme from "./my-theme.json";

ExternalPlugin.SyntaxHighlighting({
  theme: { light: "github-light", dark: myTheme },
  keepBackground: false,
});
```

## Order

The plugin runs at order 60 by default: after Obsidian Flavored Markdown, Bases and the table of contents, so they handle code blocks as plain text rather than every highlighted token, and before the description, which leaves out inline code's `{:lang}` only once this plugin has read it. Its output doesn't depend on the order: titles and highlights come from the block's meta either way.

## Configuration

| Option                | Type                                       | Default                                          | Description                                                                                                                                                                                                                                                                                          |
| --------------------- | ------------------------------------------ | ------------------------------------------------ | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `theme`               | `{ light: Theme, dark: Theme }` or `Theme` | `{ light: "github-light", dark: "github-dark" }` | The themes for light and dark mode. A theme is the name of one of [Shiki's themes](https://shiki.style/themes) or a VS Code / Shiki theme's JSON (`tokenColors` or `settings`). One theme is used in both modes, as `{ light: t, dark: t }`, so it is coloured like a pair (and by Obsidian themes). |
| `keepBackground`      | `boolean`                                  | `false`                                          | Whether to keep the theme's background colour on code blocks.                                                                                                                                                                                                                                        |
| `clipboard`           | `boolean`                                  | `true`                                           | Whether to add a clipboard copy button to code blocks.                                                                                                                                                                                                                                               |
| `tokenClassification` | `boolean`                                  | `true`                                           | Adds `data-token-type` (keyword, string, comment, …) to each token, named after Obsidian's `--code-*` colours, and colours tokens with those variables where they are set (see below).                                                                                                               |

rehype-pretty-code's own options (`defaultLang`, `grid`, `filterMetaString`, `onVisitLine`, …) are passed on to it, except `transformers`: they are Shiki transformers, which Fire Opal doesn't run, so they are ignored, with a warning.

### Code block meta

Everything rehype-pretty-code supports works as with Shiki: `title="file.ts"`, `caption="…"`, `showLineNumbers` and `showLineNumbers{10}`, highlighted lines `{1,3-5}` (with ids: `{2}#a`), highlighted words `/word/` (`/word/1-2#id`) and inline code with a language, `` `const a = 1{:ts}` ``, or a theme scope, `` `fn{:.keyword}` ``.

### Languages

Each page's languages are loaded when it is highlighted, and so are those of the fences inside its Markdown, MDX, MDC and AsciiDoc code blocks (three levels deep), so a Markdown block's ` ```python ` fence is highlighted whatever other pages use. A fence takes any of a language's names: Shiki's ids and aliases, and Prism's and Obsidian's (`markup`, `apacheconf`, `django`, `vbnet`, …). A language Fire Opal doesn't know (`dataview`, `text`, a typo) is plain text, in the same `<figure>` / `<pre>` structure; a block without a language is left alone.

### Colours and Obsidian themes

Each token carries its colours in both themes as CSS variables (`--shiki-light`, `--shiki-dark`), as Shiki writes them, and a `data-token-type` naming the Obsidian variable for the kind of token, matched from its TextMate scopes as Obsidian colours Prism's tokens:

| `data-token-type` | Variable             | Scopes (most specific wins)                                                                           |
| ----------------- | -------------------- | ----------------------------------------------------------------------------------------------------- |
| `comment`         | `--code-comment`     | `comment.*` (and everything inside a comment)                                                         |
| `string`          | `--code-string`      | `string.*`, escapes, HTML attribute names and CSS selectors, `markup.inserted`                        |
| `regexp`          | `--code-important`   | `string.regexp`, all of it (delimiters, quantifiers and flags too)                                    |
| `keyword`         | `--code-keyword`     | `keyword.*`, `storage.*`, `variable.language` (`this`), word operators (`new`, `typeof`, `and`)       |
| `operator`        | `--code-operator`    | `keyword.operator.*`, `=>`                                                                            |
| `value`           | `--code-value`       | `constant.numeric`, `constant.language`, other constants, `support.constant`, enum members            |
| `function`        | `--code-function`    | `entity.name.function`, `support.function`, types and classes (`entity.name.type`, `support.type`)    |
| `property`        | `--code-property`    | parameters, properties and fields, object, JSON and YAML keys, CSS custom properties, shell variables |
| `tag`             | `--code-tag`         | `entity.name.tag`, `markup.deleted`                                                                   |
| `important`       | `--code-important`   | headings, bold, `!important`                                                                          |
| `punctuation`     | `--code-punctuation` | `punctuation.*`, brackets (`meta.brace.*`), a Python f-string's `{` `}`                               |
| `normal`          | `--code-normal`      | everything else                                                                                       |

The plugin's stylesheet colours each token with `var(--code-<type>, var(--shiki-light))` (and `--shiki-dark` in dark mode). Without an Obsidian theme the variables are unset, so code has the Shiki theme's exact colours; with [Quartz Themes](https://github.com/quartz-community/quartz-themes-core), which ships Obsidian's stylesheet, code takes the theme's code colours, as in Obsidian.

## Documentation

See the [Quartz documentation](https://quartz.jzhao.xyz/plugins/SyntaxHighlighting) for more information.

## License

MIT
