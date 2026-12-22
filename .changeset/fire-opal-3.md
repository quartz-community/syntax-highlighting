---
"@quartz-community/syntax-highlighting": major
---

Code is highlighted with [Fire Opal](https://github.com/quartz-community/fire-opal) 2.0: Shiki's TextMate grammars (390 languages) and Shiki's theme colours, several times faster than Shiki (Quartz's docs: 371 code blocks in 0.44 s instead of 1.2 s, 0.1 s instead of 0.36 s warm). The default look is Quartz's before 5.6 again: GitHub light and dark, with Shiki's markup (`--shiki-light` / `--shiki-dark` per token). Titles, captions, line numbers, highlighted lines and words and inline `{:lang}` code work as before.

- **Removed options:** `engine` (there is one engine; `engine: shiki` output is now the default look) and `tokens` (Opal's Prism tokens and Obsidian's Prism classes, `<span class="token keyword">`, are gone). Both are ignored with a warning.
- **`theme`:** Shiki theme names or a VS Code / Shiki theme's JSON, for `light` and `dark` (or one theme for both). Shiki is no longer a peer dependency.
- **Obsidian themes:** each token keeps `data-token-type`, now matched from its TextMate scopes, and is coloured `var(--code-<type>, var(--shiki-light))` (`--shiki-dark` in dark mode): GitHub's colours without Quartz Themes, the theme's code colours with it.
- A language Fire Opal doesn't know (`dataview`) is plain text, as with Shiki. Languages are loaded per page by any name, Prism's and Obsidian's included.
- The `tokenClassifierTransformer` export (a Shiki transformer) is removed; `tokenTypeOf(scopes)` and `TOKEN_TYPES` give the classification instead.
