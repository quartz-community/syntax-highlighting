---
"@quartz-community/syntax-highlighting": patch
---

Smaller, faster code blocks with Opal: plain text between tokens is no longer wrapped in a `<span>` unless the block highlights characters (`/word/`), a quarter fewer elements for every later plugin and page to process. An empty token is kept, as in Obsidian.
