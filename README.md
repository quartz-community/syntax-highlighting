# @quartz-community/syntax-highlighting

Adds syntax highlighting to code blocks, with an optional clipboard copy button. By default code is highlighted the way Obsidian highlights it, with [Opal](https://github.com/quartz-community/opal): Prism's tokens for every language Obsidian knows, coloured with Obsidian's `--code-*` variables, so Obsidian themes colour code as they do in Obsidian. In 18 common languages it also colours what Obsidian leaves plain (types, keys, parameters, functions: see [Rich tokens](#rich-tokens)); `tokens: obsidian` gives exactly Obsidian's reading view. [Shiki](https://shiki.style/) and its themes remain available with `engine: shiki`.

Either way, [rehype-pretty-code](https://rehype-pretty.pages.dev/) adds titles, line numbers, and highlighted lines and words.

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
      engine: opal
    order: 60
```

For advanced use cases, you can override in TypeScript:

```ts title="quartz.ts (override)"
import * as ExternalPlugin from "./.quartz/plugins";

ExternalPlugin.SyntaxHighlighting({
  engine: "shiki",
  theme: { light: "github-light", dark: "github-dark" },
  keepBackground: false,
});
```

## Order

The plugin runs at order 60 by default: after Obsidian Flavored Markdown, Bases and the table of contents, so they handle code blocks as plain text rather than every highlighted token, and before the description, which leaves out inline code's `{:lang}` only once this plugin has read it. Its output doesn't depend on the order: titles and highlights come from the block's meta either way.

## Configuration

| Option                | Type                                    | Default                                          | Description                                                                                                                                                                       |
| --------------------- | --------------------------------------- | ------------------------------------------------ | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `engine`              | `"opal" \| "shiki"`                     | `"opal"`                                         | `opal`: Obsidian's tokens (Prism's, for every language Obsidian highlights) and colours. `shiki`: Shiki with `theme` and `keepBackground`.                                        |
| `theme`               | `{ light: CodeTheme, dark: CodeTheme }` | `{ light: "github-light", dark: "github-dark" }` | Shiki only: the themes to use in light and dark mode.                                                                                                                             |
| `keepBackground`      | `boolean`                               | `false`                                          | Shiki only: whether to keep the background color of the code block.                                                                                                               |
| `clipboard`           | `boolean`                               | `true`                                           | Whether to add a clipboard copy button to code blocks.                                                                                                                            |
| `tokenClassification` | `boolean`                               | `true`                                           | Adds `data-token-type` attributes (keyword, string, comment, etc.) to token spans, named after Obsidian's `--code-*` colours. Enables theme-aware code styling via CSS selectors. |
| `tokens`              | `"rich" \| "obsidian"`                  | `"rich"`                                         | Opal only. `rich`: Obsidian's tokens plus Opal's for what Obsidian leaves plain in 18 languages (see below). `obsidian`: exactly Obsidian's reading view.                         |

### Colours with Opal

Tokens get Prism's classes (`<span class="token keyword">`), as in Obsidian, and Obsidian's colours: the stylesheet colours them with the `--code-*` variables (`--code-keyword`, `--code-string`, …), which default to Obsidian's own light and dark colours. Set those variables to change the colours; an Obsidian theme (`@quartz-themes/core`) sets them as it does in Obsidian. A language Obsidian doesn't highlight stays plain text, as in Obsidian.

### Rich tokens

Obsidian's reading view (Prism) leaves much of a program plain: type references, property keys, parameters, property access and many calls get no token. With `tokens: "rich"` (the default) Opal adds tokens for them, in the classes Obsidian's stylesheet already colours, so themes colour them too. Languages with rich tokens: JavaScript, TypeScript, JSX, TSX, Python, Java, C#, Kotlin, Swift, Dart, Scala, C, C++, Go, Rust, Ruby, PHP and Lua; every other language is highlighted exactly as in Obsidian.

For TypeScript and JavaScript:

| What                                                          | Token             | Colour            |
| ------------------------------------------------------------- | ----------------- | ----------------- |
| types (`x: Foo`, `Map<K, V>`, `as Foo`, `implements Foo`)     | `class-name`      | `--code-function` |
| keys of objects, interfaces, type literals and classes        | `property`        | `--code-property` |
| parameters (also destructured, defaulted, of arrow functions) | `parameter`       | `--code-property` |
| `.prop` (not called)                                          | `property-access` | `--code-function` |
| keys and constants bound to functions                         | `function`        | `--code-function` |

The other languages get the same kinds of tokens for their own syntax; [Opal's README](https://github.com/quartz-community/opal#rich-tokens) lists them per language.

Obsidian's own tokens are never changed: the rich tokens only colour text Obsidian leaves plain. Set `tokens: "obsidian"` for exactly Obsidian's reading view.

## Documentation

See the [Quartz documentation](https://quartz.jzhao.xyz/plugins/SyntaxHighlighting) for more information.

## License

MIT
