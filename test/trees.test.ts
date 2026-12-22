import { describe, expect, it, vi } from "vitest";
import type { Root } from "hast";
import { toHtml } from "hast-util-to-html";

vi.mock("../src/scripts/clipboard.inline", () => ({ default: "" }));
vi.mock("../src/styles/clipboard.scss", () => ({ default: "" }));

import { SyntaxHighlighting } from "../src/transformer";

// rehype-pretty-code is patched (vitest.config.ts) to take Fire Opal's trees without HTML. These tests
// render the same input through the trees and through HTML (the registry removed, so the highlighter writes
// HTML and rehype-pretty-code parses it, as unpatched) and require the same result.
const TREES = Symbol.for("quartz.syntax-highlighting.trees");
const registry = globalThis as Record<symbol, Map<string, Root> | undefined>;

function blockTree(lang: string, value: string, meta: string): Root {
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
            properties: lang ? { className: [`language-${lang}`] } : {},
            data: { meta } as never,
            children: [{ type: "text", value: value + "\n" }],
          },
        ],
      },
    ],
  };
}
function inlineTree(value: string): Root {
  return {
    type: "root",
    children: [
      {
        type: "element",
        tagName: "p",
        properties: {},
        children: [
          {
            type: "element",
            tagName: "code",
            properties: {},
            children: [{ type: "text", value }],
          },
        ],
      },
    ],
  };
}

async function render(make: () => Root, viaHtml: boolean, opts = {}): Promise<string> {
  const [[plugin, options]] = SyntaxHighlighting(opts).htmlPlugins!({} as never) as [
    [(o: unknown) => (t: Root) => Promise<void>, unknown],
  ];
  const saved = registry[TREES];
  if (viaHtml) delete registry[TREES];
  try {
    const tree = make();
    await plugin(options)(tree);
    return toHtml(tree);
  } finally {
    if (viaHtml) registry[TREES] = saved;
  }
}

const CODE: Array<[lang: string, code: string]> = [
  ["ts", "const a: number = 1;\nlet b = `x ${a} y`;\n// done"],
  ["js", "let x = 1;\nlet y = x;\n\n\tfunction f(z) { return z * 2; }"],
  ["c", '/* a\nb */ int x;\n#include <stdio.h>\nchar *s = "a<b&c";'],
  ["python", 'def f(x):\n    """doc\n    string"""\n    return x  # comment'],
  ["html", '<div class="a">text &amp; <b>bold</b>\n  <!-- multi\n  line --></div>'],
  ["markdown", "# Title\n\n```js\nlet a = 1;\n```\n\n- item *em* `code`"],
  ["css", "a > b:hover { color: red; }\n@media (x) {\n  .c { margin: 0 }\n}"],
  ["bash", "echo \"héllo wörld\" | grep -E '^x' > /dev/null\nfor i in 1 2; do :; done"],
  ["rust", "fn main() {\r\n    let s = 'c';\r\n}"],
  ["json", '{\n  "a": [1, 2.5e3, true, null],\n  "b": "\\u00e9"\n}'],
  ["nosuchlanguage", "plain <text> & more\n\nsecond paragraph"],
  ["sql", "SELECT *\nFROM t -- comment\nWHERE a = 'x''y';"],
  ["diff", "--- a\n+++ b\n@@ -1 +1 @@\n-old\n+new"],
  ["ts", ""],
];

const META = [
  "",
  'title="file.ts"',
  'caption="A caption"',
  'title="t" caption="c"',
  "{2}",
  "{1,3-4}",
  "{1}#a {2}#b",
  "/a/",
  "/x/ /y/",
  "/a/1-2#v",
  '"let"',
  "showLineNumbers",
  "showLineNumbers{5}",
  'title="t" {2} /a/',
  "{1} showLineNumbers{10}",
];

describe("Fire Opal's trees reach rehype-pretty-code without HTML", () => {
  it("takes the tree path (the registry exists and is used)", async () => {
    const trees = registry[TREES];
    expect(trees).toBeInstanceOf(Map);
    const spy = vi.spyOn(trees!, "set");
    await render(() => blockTree("ts", "const a = 1;", ""), false);
    expect(spy).toHaveBeenCalled();
    spy.mockRestore();
    expect(trees!.size).toBe(0); // every tree taken back
  });

  it("gives the same blocks as through HTML", async () => {
    let n = 0;
    for (const [lang, code] of CODE) {
      for (const meta of META) {
        const make = () => blockTree(lang, code, meta);
        const viaTree = await render(make, false);
        const viaHtml = await render(make, true);
        if (viaTree !== viaHtml)
          expect({ lang, code, meta, html: viaTree }).toEqual({ lang, code, meta, html: viaHtml });
        n++;
      }
    }
    expect(n).toBe(CODE.length * META.length);
    // every block twice, through both paths: seconds on a busy machine (the workspace CI)
  }, 60_000);

  it("gives the same inline code as through HTML", async () => {
    for (const value of [
      "[1, 2]{:js}",
      "a < b && c{:ts}",
      "x{:nosuchlanguage}",
      "keyword{:.keyword}",
      "plain code",
      "\\{:js}",
    ]) {
      const make = () => inlineTree(value);
      expect(await render(make, false)).toBe(await render(make, true));
    }
  });

  it("gives the same result without token types", async () => {
    const make = () => blockTree("ts", "const a = 1;\n/* b\nc */", "{1} /a/");
    expect(await render(make, false, { tokenClassification: false })).toBe(
      await render(make, true, { tokenClassification: false }),
    );
  });
});
