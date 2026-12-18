// Opal's stylesheet (Obsidian's token colours) as text. The build replaces this module with the
// stylesheet itself (tsup.config.ts), so the bundle doesn't read it at run time; tests and
// type-checking use this file.
import { readFileSync } from "node:fs";
import { createRequire } from "node:module";

const opalStyle: string = readFileSync(
  createRequire(import.meta.url).resolve("@quartz-community/opal/styles.css"),
  "utf8",
);
export default opalStyle;
