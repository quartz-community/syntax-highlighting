---
"@quartz-community/syntax-highlighting": minor
---

New option `tokens` (Opal only), default `"rich"`: code in JavaScript, TypeScript, JSX, TSX, Python, Java, C#, Kotlin, Swift, Dart, Scala, C, C++, Go, Rust, Ruby, PHP and Lua also gets Opal's rich tokens for what Obsidian leaves plain (types, property keys, parameters, property access, calls), in the classes Obsidian themes already colour. This changes the default output for those languages (all others are unchanged); `tokens: "obsidian"` gives exactly Obsidian's reading view as before. Needs `@quartz-community/opal` with rich tokens.
