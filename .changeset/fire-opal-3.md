---
"@quartz-community/syntax-highlighting": major
---

Code is highlighted with [Fire Opal](https://github.com/quartz-community/fire-opal) 2.0: Shiki's TextMate grammars (390 languages) and Shiki's theme colours, several times faster than Shiki (Quartz's docs: 371 code blocks in 0.44 s instead of 1.2 s, 0.1 s instead of 0.36 s warm). The default look is Quartz's before 5.6 again: GitHub light and dark, with Shiki's markup (`--shiki-light` / `--shiki-dark` per token). Titles, captions, line numbers, highlighted lines and words and inline `{:lang}` code work as before.

- **Removed options:** `engine` (there is one engine; `engine: shiki` output is now the default look) and `tokens` (Opal's Prism tokens and Obsidian's Prism classes, `<span class="token keyword">`, are gone). Both are ignored, with a warning for each.
- **`transformers` is ignored:** rehype-pretty-code's `transformers` are Shiki transformers, which Fire Opal doesn't run; a config that sets them builds, with a warning.
- **`theme`:** Shiki theme names or a VS Code / Shiki theme's JSON, for `light` and `dark` (or one theme for both). Shiki is no longer a peer dependency.
- **One theme is written as a pair:** `theme: nord` is `{ light: nord, dark: nord }` (`data-theme="nord nord"`, `--shiki-light` / `--shiki-dark` per token, its font styles as `font-style` / `font-weight` / `text-decoration`), so Quartz's code colours and Obsidian themes' (Quartz Themes) apply to it as to a pair; before, its inline `color` won over them. Without Quartz Themes it has the theme's colours as before.
- **Obsidian themes:** each token keeps `data-token-type`, now matched from its TextMate scopes as Obsidian colours Prism's tokens, and is coloured `var(--code-<type>, var(--shiki-light))` (`--shiki-dark` in dark mode): GitHub's colours without Quartz Themes, the theme's code colours with it. A regular expression is one colour (its delimiters, quantifiers and flags too); brackets (`(` `[`, a decorator's too) and a Python f-string's `{` `}` are punctuation; JSON keys with their quotes, class fields, type-literal keys, Python's `self.x`, CSS custom properties and shell variables are properties.
- A language Fire Opal doesn't know (`dataview`) is plain text, as with Shiki. Languages are loaded per page by any name, Prism's and Obsidian's included, and so are the languages of the fences in Markdown (MDX, MDC, AsciiDoc) code blocks: a ` ```md ` block's ` ```python ` fence is highlighted however the site's other pages are.
- Whitespace before an underlined or struck-through token is a plain span of its own, as with Shiki, not underlined with it.
- The bundle is about 170 KB instead of 570 KB: the HTML parser and serializer rehype-pretty-code would use are left out, since Fire Opal hands it trees.
- The `tokenClassifierTransformer` export (a Shiki transformer) is removed; `tokenTypeOf(scopes)` and `TOKEN_TYPES` give the classification instead.
