---
"@quartz-community/syntax-highlighting": minor
---

New option `tokens` (Opal only), default `"rich"`: TypeScript, TSX and JavaScript code also gets Opal's rich tokens for what Obsidian leaves plain (types, property keys, parameters, property access), in the classes Obsidian themes already colour. This changes the default output for those languages; `tokens: "obsidian"` gives exactly Obsidian's reading view as before. Needs `@quartz-community/opal` with rich tokens.
