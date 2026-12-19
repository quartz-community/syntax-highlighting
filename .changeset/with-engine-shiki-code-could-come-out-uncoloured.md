---
"@quartz-community/syntax-highlighting": patch
---

With `engine: shiki`, code could come out uncoloured on a busy machine (a CI runner): token classification makes Shiki tokenize each line twice, and its 500 ms time limit could cut only the first pass short, the one that also compiles the grammar. Shiki then threw and the block was shown as plain text. The classifier now turns the time limit off, unless one was set.
