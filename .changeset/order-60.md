---
"@quartz-community/syntax-highlighting": minor
---

Runs at order 60 by default (was 20): after Obsidian Flavored Markdown, Bases and the table of contents, so they no longer walk every highlighted token of every code block (a code-heavy site builds with about 12% less CPU). The output is the same at any order before the description (70): a code block keeps its title and highlights when a plugin before this one re-parses the page, and the attributes rehype-pretty-code adds now have hast's camelCase names (`dataLanguage`), as other plugins expect.
