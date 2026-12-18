---
"@quartz-community/syntax-highlighting": patch
---

Shiki ships in chunks of its own, loaded only with `engine: shiki`: each of Quartz's build threads loads a 4 MB plugin instead of 14 MB (about 75 instead of 115 ms), and a build uses about 250 MB less memory.
