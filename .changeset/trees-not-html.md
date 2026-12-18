---
"@quartz-community/syntax-highlighting": patch
---

Faster highlighting with Opal: rehype-pretty-code now takes Opal's trees directly instead of rendering them to HTML and parsing that again (996 typical code blocks: 805 → 401 ms on the first pass, 624 → 254 ms once warm), and Shiki is only loaded when `engine: shiki` is set. The output is unchanged.
