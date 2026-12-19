---
"@quartz-community/syntax-highlighting": patch
---

Code shown without highlighting now says why: with `engine: shiki`, a language that fails to load (or a name Shiki doesn't know) gave uncoloured code silently. Each such language is reported once, with the error.
