## 3.0.1

### Patch Changes

- 658e659: Fire Opal 2.1.0. Highlighting is unchanged: the rehype plugin writes the same markup as 2.0, and Quartz's themes (from `@shikijs/themes`) are unaffected by its `colorReplacements` fix.

## 3.0.0

### Major Changes

- 2e653f0: Code is highlighted with [Fire Opal](https://github.com/quartz-community/fire-opal) 2.0: Shiki's TextMate grammars (390 languages) and Shiki's theme colours, several times faster than Shiki (Quartz's docs: 371 code blocks in 0.44 s instead of 1.2 s, 0.1 s instead of 0.36 s warm). The default look is Quartz's before 5.6 again: GitHub light and dark, with Shiki's markup (`--shiki-light` / `--shiki-dark` per token). Titles, captions, line numbers, highlighted lines and words and inline `{:lang}` code work as before.

  - **Removed options:** `engine` (there is one engine; `engine: shiki` output is now the default look) and `tokens` (Opal's Prism tokens and Obsidian's Prism classes, `<span class="token keyword">`, are gone). Both are ignored, with a warning for each.
  - **`transformers` is ignored:** rehype-pretty-code's `transformers` are Shiki transformers, which Fire Opal doesn't run; a config that sets them builds, with a warning.
  - **`theme`:** Shiki theme names or a VS Code / Shiki theme's JSON, for `light` and `dark` (or one theme for both). Shiki is no longer a peer dependency.
  - **One theme is written as a pair:** `theme: nord` is `{ light: nord, dark: nord }` (`data-theme="nord nord"`, `--shiki-light` / `--shiki-dark` per token, its font styles as `font-style` / `font-weight` / `text-decoration`), so Quartz's code colours and Obsidian themes' (Quartz Themes) apply to it as to a pair; before, its inline `color` won over them. Without Quartz Themes it has the theme's colours as before.
  - **Obsidian themes:** each token keeps `data-token-type`, now matched from its TextMate scopes as Obsidian colours Prism's tokens, and is coloured `var(--code-<type>, var(--shiki-light))` (`--shiki-dark` in dark mode): GitHub's colours without Quartz Themes, the theme's code colours with it. A regular expression is one colour (its delimiters, quantifiers and flags too); brackets (`(` `[`, a decorator's too) and a Python f-string's `{` `}` are punctuation; JSON keys with their quotes, class fields, type-literal keys, Python's `self.x`, CSS custom properties and shell variables are properties. HTML attribute values take Obsidian's attribute-value colour (`--code-function`), their quotes punctuation.
  - A language Fire Opal doesn't know (`dataview`) is plain text, as with Shiki. Languages are loaded per page by any name, Prism's and Obsidian's included, and so are the languages of the fences in Markdown (MDX, MDC, AsciiDoc) code blocks: a ` ```md ` block's ` ```python ` fence is highlighted however the site's other pages are.
  - Whitespace before an underlined or struck-through token is a plain span of its own, as with Shiki, not underlined with it.
  - The bundle is about 170 KB instead of 570 KB: the HTML parser and serializer rehype-pretty-code would use are left out, since Fire Opal hands it trees.
  - The `tokenClassifierTransformer` export (a Shiki transformer) is removed; `tokenTypeOf(scopes)` and `TOKEN_TYPES` give the classification instead.

## 2.2.0

### Minor Changes

- c9305e5: New option `tokens` (Opal only), default `"rich"`: code in JavaScript, TypeScript, JSX, TSX, Python, Java, C#, Kotlin, Swift, Dart, Scala, C, C++, Go, Rust, Ruby, PHP and Lua also gets Opal's rich tokens for what Obsidian leaves plain (types, property keys, parameters, property access, calls), in the classes Obsidian themes already colour. This changes the default output for those languages (all others are unchanged); `tokens: "obsidian"` gives exactly Obsidian's reading view as before. Uses `@quartz-community/opal` 1.1.0.

## 2.1.4

### Patch Changes

- a1a7d89: With `engine: shiki`, code could come out uncoloured on a busy machine (a CI runner): token classification makes Shiki tokenize each line twice, and its 500 ms time limit could cut only the first pass short, the one that also compiles the grammar. Shiki then threw and the block was shown as plain text. The classifier now turns the time limit off, unless one was set.

## 2.1.3

### Patch Changes

- fbbf0ff: Code shown without highlighting now says why: with `engine: shiki`, a language that fails to load (or a name Shiki doesn't know) gave uncoloured code silently. Each such language is reported once, with the error.

## 2.1.2

### Patch Changes

- 9b48d42: Code blocks in popover previews get a working copy button (needs Quartz 5.6, which announces previews with a `popover` event).

## 2.1.1

### Patch Changes

- 5200580: With Opal, rehype-pretty-code no longer walks every page to collect languages to load (Opal has them all): about 1% less CPU in a build.

## 2.1.0

### Minor Changes

- 0937b12: Runs at order 60 by default (was 20): after Obsidian Flavored Markdown, Bases and the table of contents, so they no longer walk every highlighted token of every code block (a code-heavy site builds with about 12% less CPU). The output is the same at any order before the description (70): a code block keeps its title and highlights when a plugin before this one re-parses the page, and the attributes rehype-pretty-code adds now have hast's camelCase names (`dataLanguage`), as other plugins expect.

### Patch Changes

- d76b68c: Smaller, faster code blocks with Opal: plain text between tokens is no longer wrapped in a `<span>` unless the block highlights characters (`/word/`), a quarter fewer elements for every later plugin and page to process. An empty token is kept, as in Obsidian.
- eea6556: Shiki ships in chunks of its own, loaded only with `engine: shiki`: each of Quartz's build threads loads a 4 MB plugin instead of 14 MB (about 75 instead of 115 ms), and a build uses about 250 MB less memory.
- f98d77e: Faster highlighting with Opal: rehype-pretty-code now takes Opal's trees directly instead of rendering them to HTML and parsing that again (996 typical code blocks: 805 → 401 ms on the first pass, 624 → 254 ms once warm), and Shiki is only loaded when `engine: shiki` is set. The output is unchanged.

## 2.0.0

### Major Changes

- 7d51fdc: Code is now highlighted the way Obsidian highlights it, with [Opal](https://github.com/quartz-community/opal): Prism's tokens for every language Obsidian knows (`<span class="token keyword">`), coloured with Obsidian's `--code-*` variables, so Obsidian themes colour code as they do in Obsidian. Titles, line numbers and highlighted lines and words work as before (rehype-pretty-code still adds them), and highlighting is several times faster (996 typical code blocks: 5.6 s → 0.8 s).

  To keep Shiki and its themes, set `engine: shiki`: `theme` and `keepBackground` apply only there. `data-token-type` now names Obsidian's colours for Opal's tokens; a language Obsidian doesn't highlight is plain text, as in Obsidian.

## 1.0.5

### Patch Changes

- 901e0d8: Code blocks no longer get a second copy button when the page re-renders (for example after unlocking an encrypted page); blocks that already have a button are left alone, and newly revealed blocks still get one.

## 1.0.4

### Patch Changes

- 0c82675: The copy button's stylesheet is in Quartz's base layer, so themes (e.g. `@quartz-themes/core`'s `obsidian` layer) can restyle the button; unlayered, it beat every theme rule.

## 1.0.3

### Patch Changes

- d0a1445: Uses Quartz's own `preact` instead of bundling a second copy (`noExternal` in the build overrode the externals). Components now share one Preact instance with Quartz and other plugins, so hooks and context work across them, and the bundle is smaller.

## 1.0.2

### Patch Changes

- 450ef39: The manifest declares that the plugin provides the code blocks' clipboard button (`quartz.capabilities`), so plugins that use it (e.g. Mermaid controls) can declare the dependency and Quartz 5.1+ can report it when the plugin is off. Older versions ignore the field.

## 1.0.1

### Patch Changes

- Add `shiki` to devDependencies so the package can be built from source.

  `shiki` was declared only as a required peer dependency. Quartz sets
  `legacy-peer-deps=true` in its root `.npmrc`, which npm inherits when the plugin loader
  runs `npm install` inside `.quartz/plugins/`. Peers are then not auto-installed, so
  building this plugin from a `github:` source failed with `Could not resolve "shiki"`.

  Declaring it as a devDependency guarantees build-time availability. It is pruned by the
  loader afterwards via `npm prune --omit=dev`, and remains a peer for consumers.

# Changelog

## 1.0.0

### Major Changes

- Stable 1.0 release. All `@quartz-community/*` dependencies now use `^1.0.0` ranges.

  Pre-1.0 caret ranges pinned the minor version (`^0.2.1` means `>=0.2.1 <0.3.0`), so
  published fixes to shared packages could never be resolved by dependents. Moving the
  ecosystem to 1.0 makes caret ranges behave conventionally.

All notable changes to this project will be documented in this file.

The format is based on [Keep a Changelog](https://keepachangelog.com/en/1.1.0/)
and this project adheres to [Semantic Versioning](https://semver.org/spec/v2.0.0.html).

## [Unreleased]

### Added

- Initial Quartz community plugin template.
