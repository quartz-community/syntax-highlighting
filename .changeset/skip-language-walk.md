---
"@quartz-community/syntax-highlighting": patch
---

With Opal, rehype-pretty-code no longer walks every page to collect languages to load (Opal has them all): about 1% less CPU in a build.
