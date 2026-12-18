import { describe, expect, it, vi } from "vitest";
import type { Element, Root } from "hast";
import type { Root as MdastRoot } from "mdast";
import { VFile } from "vfile";
import { toHtml } from "hast-util-to-html";

vi.mock("../src/scripts/clipboard.inline", () => ({ default: "" }));
vi.mock("../src/styles/clipboard.scss", () => ({ default: "" }));

import { rehypeDropMeta, remarkKeepMeta } from "../src/meta";
import { SyntaxHighlighting } from "../src/transformer";

// Highlighting may run after a plugin that re-parses the page (Obsidian Flavored Markdown's
// rehype-raw), which keeps attributes but drops `data` and normalizes property names. The output
// must not depend on that.

function codeBlock(props: Element["properties"], data?: object): Root {
  return {
    type: "root",
    children: [
      {
        type: "element",
        tagName: "pre",
        properties: {},
        children: [
          {
            type: "element",
            tagName: "code",
            properties: props,
            ...(data ? { data } : {}),
            children: [{ type: "text", value: "let x = 1;\nlet y = 2;\n" }],
          },
        ],
      },
    ],
  };
}

async function highlight(tree: Root): Promise<Root> {
  const [[plugin, options]] = SyntaxHighlighting().htmlPlugins!({} as never) as [
    [(o: unknown) => (t: Root) => Promise<void>, unknown],
  ];
  await plugin(options)(tree);
  return tree;
}

const keys = (node: Root | Element, out = new Set<string>()): Set<string> => {
  for (const child of node.children)
    if (child.type === "element") {
      Object.keys(child.properties).forEach((k) => out.add(k));
      keys(child, out);
    }
  return out;
};

describe("highlighting after a re-parse", () => {
  it("names properties as hast does (camelCase), as a re-parse would", async () => {
    const tree = await highlight(
      codeBlock({ className: ["language-js"] }, { meta: 'title="a.js" {2}' }),
    );
    const names = [...keys(tree)];
    expect(names).toEqual(
      expect.arrayContaining([
        "dataRehypePrettyCodeFigure",
        "dataRehypePrettyCodeTitle",
        "dataLanguage",
        "dataTheme",
        "dataLine",
        "dataHighlightedLine",
      ]),
    );
    expect(names.filter((n) => n.startsWith("data-"))).toEqual([]);
  });

  it("takes the meta from the metastring property when the data is gone", async () => {
    const viaData = toHtml(
      await highlight(codeBlock({ className: ["language-js"] }, { meta: 'title="a.js" {2}' })),
    );
    const viaProperty = toHtml(
      await highlight(codeBlock({ className: ["language-js"], metastring: 'title="a.js" {2}' })),
    );
    expect(viaProperty).toContain(">a.js</figcaption>");
    expect(viaProperty).toBe(viaData);
  });

  it("puts the meta on the code element as metastring (remark)", () => {
    const tree: MdastRoot = {
      type: "root",
      children: [{ type: "code", lang: "js", meta: 'title="a"', value: "x" }],
    };
    remarkKeepMeta()(tree, new VFile());
    expect(tree.children[0]!.data).toEqual({ hProperties: { metastring: 'title="a"' } });
  });

  it("removes a metastring left on a block it doesn't highlight", () => {
    const md: MdastRoot = {
      type: "root",
      children: [{ type: "code", lang: null, meta: "{1}", value: "x" }],
    };
    const file = new VFile();
    remarkKeepMeta()(md, file);
    const tree = codeBlock({ metastring: "{1}" });
    rehypeDropMeta()(tree, file);
    expect(toHtml(tree)).not.toContain("metastring");
    // a page without one isn't walked
    const untouched = codeBlock({ metastring: "{1}" });
    rehypeDropMeta()(untouched, new VFile());
    expect(toHtml(untouched)).toContain("metastring");
  });
});
