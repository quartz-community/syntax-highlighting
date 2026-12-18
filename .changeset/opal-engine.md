---
"@quartz-community/syntax-highlighting": major
---

Code is now highlighted the way Obsidian highlights it, with [Opal](https://github.com/quartz-community/opal): Prism's tokens for every language Obsidian knows (`<span class="token keyword">`), coloured with Obsidian's `--code-*` variables, so Obsidian themes colour code as they do in Obsidian. Titles, line numbers and highlighted lines and words work as before (rehype-pretty-code still adds them), and highlighting is several times faster (996 typical code blocks: 5.6 s → 0.8 s).

To keep Shiki and its themes, set `engine: shiki`: `theme` and `keepBackground` apply only there. `data-token-type` now names Obsidian's colours for Opal's tokens; a language Obsidian doesn't highlight is plain text, as in Obsidian.
