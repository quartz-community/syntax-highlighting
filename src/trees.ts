import type { Root } from "hast";
import { toHtml } from "hast-util-to-html";

// Must match TREES_SYMBOL in scripts/rehype-pretty-code-patch.ts.
const TREES = Symbol.for("quartz.syntax-highlighting.trees");

let next = 0;

/**
 * What `codeToHtml` returns for rehype-pretty-code: with its parser patched (the build and the
 * tests patch it, see scripts/rehype-pretty-code-patch.ts), a key under which the tree is kept until
 * that parser takes it back, so the tree is never rendered to HTML and parsed again. Without the
 * patch (the registry is made by the patched module), the tree as HTML.
 */
export function handOver(tree: Root): string {
  const trees = (globalThis as Record<symbol, Map<string, Root> | undefined>)[TREES];
  if (!trees) return toHtml(tree);
  // a NUL can't occur in HTML a highlighter writes, so no real output is taken for a key
  const key = `\u0000opal-tree:${next++}`;
  trees.set(key, tree);
  return key;
}
