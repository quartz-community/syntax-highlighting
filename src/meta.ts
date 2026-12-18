import type { Element, Root as HastRoot } from "hast";
import type { Root as MdastRoot } from "mdast";
import type { VFile } from "vfile";

/** File data key: the page has a code block whose `metastring` rehype-pretty-code won't take up. */
const LEFTOVER_META = "syntaxHighlightingLeftoverMeta";

type MdNode = {
  type: string;
  children?: MdNode[];
  lang?: string | null;
  meta?: string | null;
  data?: Record<string, unknown>;
};

/**
 * remark: each code block's meta (`title="…" {1-3}`) also as the `metastring` property of the
 * `<code>` it becomes. remark-rehype keeps the meta in the element's `data`, which a plugin that
 * re-parses the page (rehype-raw, in Obsidian Flavored Markdown) drops before highlighting when
 * highlighting runs after it; rehype-pretty-code reads the property then.
 */
export function remarkKeepMeta() {
  return (tree: MdastRoot, file: VFile) => {
    const walk = (node: MdNode): void => {
      if (node.type === "code" && node.meta) {
        const data = (node.data ??= {});
        data.hProperties = { ...(data.hProperties as object | undefined), metastring: node.meta };
        // rehype-pretty-code skips a block without a language (and math): its property would stay
        if (!node.lang || node.lang === "math")
          (file.data as Record<string, unknown>)[LEFTOVER_META] = true;
      }
      if (node.children) for (const child of node.children) walk(child);
    };
    walk(tree as unknown as MdNode);
  };
}

/** rehype, after rehype-pretty-code: removes a `metastring` it left (only on pages that have one). */
export function rehypeDropMeta() {
  return (tree: HastRoot, file: VFile) => {
    if (!(file.data as Record<string, unknown>)[LEFTOVER_META]) return;
    const walk = (node: HastRoot | Element): void => {
      for (const child of node.children) {
        if (child.type !== "element") continue;
        if (child.tagName === "code") delete child.properties.metastring;
        walk(child);
      }
    };
    walk(tree);
  };
}
