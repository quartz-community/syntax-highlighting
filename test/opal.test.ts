import { describe, expect, it, vi } from "vitest";
import type { Element, ElementContent, Root } from "hast";
import { toHtml } from "hast-util-to-html";

vi.mock("../src/scripts/clipboard.inline", () => ({ default: "" }));
vi.mock("../src/styles/clipboard.scss", () => ({ default: ".clipboard-button{opacity:0}" }));

import { splitLines } from "../src/opal";
import { SyntaxHighlighting } from "../src/transformer";

const span = (cls: string, ...children: ElementContent[]): Element => ({
  type: "element",
  tagName: "span",
  properties: { className: ["token", cls] },
  children,
});
const text = (value: string): ElementContent => ({ type: "text", value });
const html = (lines: ElementContent[][]) =>
  lines.map((l) => toHtml({ type: "root", children: l })).join("|");

describe("splitLines", () => {
  it("closes a token at a line break and opens it again on the next line", () => {
    const lines = splitLines([text("a "), span("comment", text("/* one\ntwo */")), text(" b")]);
    expect(html(lines)).toBe(
      'a <span class="token comment">/* one</span>|<span class="token comment">two */</span> b',
    );
  });

  it("breaks a CRLF line ending like LF, without its CR; reads a lone CR as LF", () => {
    const lines = splitLines([span("comment", text("/* a\r\nb */")), text(" x\r\ny\r")]);
    expect(html(lines)).toBe(
      '<span class="token comment">/* a</span>|<span class="token comment">b */</span> x|y\n',
    );
  });

  it("drops tokens a break leaves empty, and keeps empty lines", () => {
    const lines = splitLines([span("string", text("x\n")), text("\ny")]);
    expect(html(lines)).toBe('<span class="token string">x</span>||y');
  });

  it("splits nested tokens with all their parents", () => {
    const lines = splitLines([span("outer", text("a"), span("inner", text("b\nc")), text("d"))]);
    expect(html(lines)).toBe(
      '<span class="token outer">a<span class="token inner">b</span></span>|' +
        '<span class="token outer"><span class="token inner">c</span>d</span>',
    );
  });
});

/** A Markdown code block as remark-rehype makes it: `<pre><code class="language-…">`, meta on data. */
function block(lang: string, value: string, meta = ""): Root {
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

async function render(tree: Root, opts = {}): Promise<string> {
  const [[plugin, options]] = SyntaxHighlighting(opts).htmlPlugins!({} as never) as [
    [(o: unknown) => (t: Root) => Promise<void>, unknown],
  ];
  await plugin(options)(tree);
  return toHtml(tree);
}

describe("SyntaxHighlighting with Opal (the default)", () => {
  it("gives Obsidian's tokens in rehype-pretty-code's structure", async () => {
    const out = await render(block("ts", "const a = 1;\nlet b = 2;"));
    expect(out).toContain("<figure data-rehype-pretty-code-figure");
    expect(out).toContain('data-theme="opal"');
    expect(out).toContain('class="language-ts"');
    expect(out).toContain(
      '<span data-line=""><span class="token keyword" data-token-type="keyword">const</span>',
    );
    expect(out.match(/data-line=""/g)).toHaveLength(2);
  });

  it("keeps titles and highlighted lines and characters", async () => {
    const out = await render(block("js", "let x = 1;\nlet y = x;", 'title="a.js" {2} /x/'));
    expect(out).toContain("<figcaption data-rehype-pretty-code-title");
    expect(out).toContain(">a.js</figcaption>");
    expect(out).toMatch(/<span data-line="" data-highlighted-line="">.*let.*y/);
    expect(out).toContain('<mark data-highlighted-chars=""><span>x</span></mark>');
  });

  // (rehype-pretty-code ignores showLineNumbers after a /chars/ highlight, with Shiki too)
  it("wraps plain text in spans only where characters are highlighted", async () => {
    const plain = await render(block("js", "let x = 1;", "{1}"));
    expect(plain).toContain('<span class="token keyword" data-token-type="keyword">let</span> x ');
    const chars = await render(block("js", "let x = 1;", "/x/"));
    expect(chars).toContain("<span> </span><mark data-highlighted-chars");
  });

  it("keeps line numbers", async () => {
    const out = await render(block("js", "let x = 1;\nlet y = x;", "showLineNumbers{5}"));
    expect(out).toContain('data-line-numbers=""');
    expect(out).toContain("counter-set: line 4;");
  });

  it("splits a multi-line comment into one token per line", async () => {
    const out = await render(block("c", "/* a\nb */ int x;"));
    expect(out).toContain('<span class="token comment" data-token-type="comment">/* a</span>');
    expect(out).toContain('<span class="token comment" data-token-type="comment">b */</span>');
  });

  it("leaves a language Obsidian doesn't highlight as plain text, in the same structure", async () => {
    const out = await render(block("nosuchlanguage", "some <text>"));
    expect(out).toContain("<figure data-rehype-pretty-code-figure");
    expect(out).toContain('<span data-line="">some &#x3C;text></span>');
    expect(out).not.toContain("token");
  });

  it("highlights inline code with {:lang}", async () => {
    const tree: Root = {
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
              children: [{ type: "text", value: "[1, 2]{:js}" }],
            },
          ],
        },
      ],
    };
    const out = await render(tree);
    expect(out).toContain('<span class="token number" data-token-type="value">1</span>');
    expect(out).not.toContain("{:js}");
  });

  it("passes rehype-pretty-code's other options through (defaultLang)", async () => {
    const out = await render(block("", "const a = 1;"), { defaultLang: "ts" });
    expect(out).toContain('<span class="token keyword" data-token-type="keyword">const</span>');
  });

  it("can leave out data-token-type", async () => {
    const out = await render(block("ts", "const a = 1;"), { tokenClassification: false });
    expect(out).toContain('<span class="token keyword">const</span>');
    expect(out).not.toContain("data-token-type");
  });

  it("adds Opal's rich tokens by default (TypeScript types, keys, parameters)", async () => {
    const out = await render(block("ts", "interface A {\n  head: Foo\n}\nfunction f(x: Bar) {}"));
    expect(out).toContain('<span class="token property" data-token-type="property">head</span>');
    expect(out).toContain('<span class="token class-name" data-token-type="function">Foo</span>');
    expect(out).toContain('<span class="token parameter" data-token-type="property">x</span>');
  });

  it("gives exactly Obsidian's tokens with tokens: obsidian", async () => {
    const out = await render(block("ts", "interface A {\n  head: Foo\n}"), { tokens: "obsidian" });
    expect(out).not.toContain(">head</span>");
    expect(out).not.toContain(">Foo</span>");
    expect(out).toContain('<span class="token keyword" data-token-type="keyword">interface</span>');
  });

  it("ships Opal's colours in Quartz's base layer", () => {
    const css = SyntaxHighlighting({ clipboard: false }).externalResources!({} as never)?.css ?? [];
    expect(css).toHaveLength(1);
    const content = "content" in css[0]! ? css[0]!.content : "";
    expect(content.startsWith("@layer quartz-base {")).toBe(true);
    expect(content).toContain("--code-keyword");
  });
});

describe("SyntaxHighlighting with Shiki", () => {
  it("still highlights with Shiki's themes, without Opal's stylesheet", async () => {
    // a language that fails to load is reported (see the next test): shown here if it happens
    const warn = vi.spyOn(console, "warn").mockImplementation(() => {});
    const out = await render(block("ts", "const a = 1;"), { engine: "shiki" });
    const warnings = warn.mock.calls.map((c) => c.join(" ")).join("\n");
    warn.mockRestore();
    expect(out).toContain('data-theme="github-light github-dark"');
    expect(out, `uncoloured; warnings: ${warnings || "none"}`).toContain("--shiki-light");
    const css =
      SyntaxHighlighting({ engine: "shiki", clipboard: false }).externalResources!({} as never)
        ?.css ?? [];
    expect(css).toEqual([]);
  });
});

describe("code that can't be highlighted", () => {
  it("is reported once per language with Shiki, with the reason", async () => {
    const warn = vi.spyOn(console, "warn").mockImplementation(() => {});
    try {
      const out = await render(block("notalanguage", "a b c"), { engine: "shiki" });
      await render(block("notalanguage", "d e f"), { engine: "shiki" });
      expect(out).toContain("a b c");
      const calls = warn.mock.calls.map((c) => c.join(" "));
      const ours = calls.filter((c) => c.includes('"notalanguage"'));
      expect(ours).toHaveLength(1);
      expect(ours[0]).toContain("[syntax-highlighting]");
      expect(ours[0]).toContain("without highlighting");
    } finally {
      warn.mockRestore();
    }
  });

  it("isn't reported with Opal, which loads no languages", async () => {
    const warn = vi.spyOn(console, "warn").mockImplementation(() => {});
    try {
      await render(block("alsonotalanguage", "x"));
      expect(warn.mock.calls.filter((c) => c.join(" ").includes("alsonotalanguage"))).toEqual([]);
    } finally {
      warn.mockRestore();
    }
  });
});
