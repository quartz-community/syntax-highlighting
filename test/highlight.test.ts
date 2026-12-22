import { describe, expect, it, vi } from "vitest";
import type { Root } from "hast";
import { toHtml } from "hast-util-to-html";
import { createHighlighter, type BundledLanguage } from "shiki";

vi.mock("../src/scripts/clipboard.inline", () => ({ default: "" }));
vi.mock("../src/styles/clipboard.scss", () => ({ default: ".clipboard-button{opacity:0}" }));

import { SyntaxHighlighting } from "../src/transformer";
import { tokenTypeOf } from "../src/token-types";
import { embeddedBlocks } from "../src/embedded";
import { loadLanguages, scopeTokenizerFor } from "fire-opal";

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

function inline(value: string): Root {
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

async function render(tree: Root, opts = {}): Promise<string> {
  const [[plugin, options]] = SyntaxHighlighting(opts).htmlPlugins!({} as never) as [
    [(o: unknown) => (t: Root) => Promise<void>, unknown],
  ];
  await plugin(options)(tree);
  return toHtml(tree);
}

describe("SyntaxHighlighting", () => {
  it("gives Shiki's markup with GitHub's light and dark colours as variables", async () => {
    const out = await render(block("ts", "const a = 1;\nlet b = 2;"));
    expect(out).toContain("<figure data-rehype-pretty-code-figure");
    expect(out).toContain('data-theme="github-light github-dark"');
    expect(out).toContain('data-language="ts"');
    expect(out).toContain(
      '<span data-line=""><span style="--shiki-light:#d73a49;--shiki-dark:#f97583" data-token-type="keyword">const</span>',
    );
    expect(out.match(/data-line=""/g)).toHaveLength(2);
    // the theme's background stays out (keepBackground: false)
    expect(out).not.toContain("--shiki-light-bg");
  });

  it("puts whitespace before a token into it, as Shiki does", async () => {
    const out = await render(block("ts", "let  x = 1;"));
    expect(out).toContain('data-token-type="normal">  x </span>');
    expect(out).toContain('data-token-type="value"> 1</span>');
  });

  it("keeps titles, captions and highlighted lines and characters", async () => {
    const out = await render(
      block("js", "let x = 1;\nlet y = x;", 'title="a.js" caption="c" {2} /x/'),
    );
    expect(out).toContain(">a.js</div>");
    expect(out).toContain("<figcaption data-rehype-pretty-code-caption");
    expect(out).toMatch(/<span data-line="" data-highlighted-line="">.*let.*y/);
    expect(out).toMatch(/<mark data-token-type="normal" data-highlighted-chars=""><span style/);
  });

  it("keeps line numbers", async () => {
    const out = await render(block("js", "let x = 1;\nlet y = x;", "showLineNumbers{5}"));
    expect(out).toContain('data-line-numbers=""');
    expect(out).toContain("counter-set: line 4;");
  });

  it("splits a multi-line comment into one token per line", async () => {
    const out = await render(block("c", "/* a\nb */ int x;"));
    expect(out).toContain('data-token-type="comment">/* a</span>');
    expect(out).toContain('data-token-type="comment">b */</span>');
  });

  it("breaks CRLF and lone CR line endings like LF", async () => {
    const out = await render(block("rust", "fn main() {\r\n    let s = 'c';\r}"));
    expect(out.match(/data-line=""/g)).toHaveLength(3);
    expect(out).not.toContain("\r");
  });

  it("leaves an unknown language (or Obsidian's own, like dataview) plain, in the same structure", async () => {
    const warn = vi.spyOn(console, "warn").mockImplementation(() => {});
    try {
      for (const lang of ["nosuchlanguage", "dataview"]) {
        const out = await render(block(lang, "some <text>\nTABLE x"));
        expect(out).toContain("<figure data-rehype-pretty-code-figure");
        expect(out).toContain(`data-language="${lang}"`);
        // unstyled, as Shiki's plaintext: the page's text colour
        expect(out).toContain('<span data-line=""><span>some &#x3C;text></span></span>');
      }
      // not a failure: nothing to report
      expect(warn).not.toHaveBeenCalled();
    } finally {
      warn.mockRestore();
    }
  });

  it("leaves a block without a language alone", async () => {
    const out = await render(block("", "plain"));
    expect(out).toBe("<pre><code>plain\n</code></pre>");
  });

  it("loads languages by any name (Obsidian's and Prism's too)", async () => {
    for (const [lang, code] of [
      ["py", "x = 1"],
      ["markup", "<a>x</a>"],
      ["sh", "echo 1"],
      ["c++", "int x = 1;"],
      ["yml", "x: 1"],
    ]) {
      const out = await render(block(lang!, code!));
      expect(out, lang).toMatch(/--shiki-light:#(?!24292e)/);
    }
  });

  it("highlights inline code with {:lang} and colours {:.scope} with the theme", async () => {
    const out = await render(inline("[1, 2]{:js}"));
    expect(out).toContain(
      '<span style="--shiki-light:#005cc5;--shiki-dark:#79b8ff" data-token-type="value">1</span>',
    );
    expect(out).not.toContain("{:js}");
    const scope = await render(inline("fn{:.keyword}"));
    expect(scope.toLowerCase()).toContain("--shiki-light:#d73a49");
  });

  it("passes rehype-pretty-code's other options through (defaultLang)", async () => {
    const out = await render(block("", "const a = 1;"), { defaultLang: "ts" });
    expect(out).toContain('data-token-type="keyword">const</span>');
  });

  it("can leave out data-token-type and its stylesheet", async () => {
    const out = await render(block("ts", "const a = 1;"), { tokenClassification: false });
    expect(out).toContain('<span style="--shiki-light:#d73a49;--shiki-dark:#f97583">const</span>');
    expect(out).not.toContain("data-token-type");
    const css =
      SyntaxHighlighting({ tokenClassification: false, clipboard: false }).externalResources!(
        {} as never,
      )?.css ?? [];
    expect(css).toEqual([]);
  });

  it("takes other Shiki themes by name, a theme's JSON, and one theme for both modes", async () => {
    const byName = await render(block("ts", "const a = 1;"), {
      theme: { light: "min-light", dark: "nord" },
    });
    expect(byName).toContain('data-theme="min-light nord"');
    const json = {
      name: "mine",
      tokenColors: [{ scope: "storage", settings: { foreground: "#123456" } }],
      colors: { "editor.foreground": "#000000" },
    };
    const custom = await render(block("ts", "const a = 1;"), {
      theme: { light: json, dark: json },
    });
    expect(custom).toContain("--shiki-light:#123456;--shiki-dark:#123456");
  });

  it("writes one theme as the same theme in both modes, so stylesheets for two themes apply", async () => {
    const one = await render(block("ts", "const a = 1;"), { theme: "nord" });
    // `code[data-theme*=" "]` (Quartz's and the token types' rules) matches it
    expect(one).toContain('data-theme="nord nord"');
    expect(one).toMatch(
      /<span style="--shiki-light:(#[0-9a-f]{6});--shiki-dark:\1" data-token-type="keyword">const/,
    );
    expect(one).not.toContain("color:");
    // a theme's JSON too
    const json = {
      tokenColors: [{ scope: "storage", settings: { foreground: "#123456" } }],
      colors: { "editor.foreground": "#000000" },
    };
    const custom = await render(block("ts", "const a = 1;"), { theme: json });
    expect(custom).toContain('data-theme="custom custom"');
    expect(custom).toContain("--shiki-light:#123456;--shiki-dark:#123456");
  });

  it("gives one theme Shiki's colours, and its font styles as properties", async () => {
    const theme = {
      name: "italic-comments",
      type: "dark" as const,
      colors: { "editor.foreground": "#eeeeee", "editor.background": "#111111" },
      tokenColors: [
        { scope: "comment", settings: { foreground: "#888888", fontStyle: "italic" } },
        { scope: "storage", settings: { foreground: "#ff8800", fontStyle: "bold underline" } },
        { scope: "string", settings: { foreground: "#00ff00" } },
      ],
    };
    const code = 'const a = "x"; // c\nlet b = 2;';
    const shiki = await createHighlighter({
      themes: [{ ...theme, settings: theme.tokenColors }],
      langs: ["ts"],
    });
    const expected = shiki
      .codeToTokens(code, { lang: "ts", theme: "italic-comments", tokenizeTimeLimit: 0 })
      .tokens.map((line) =>
        line
          .flatMap((t) => [...t.content].filter((c) => c.trim()).map(() => t.color))
          .join(" ")
          .toLowerCase(),
      );
    const out = await render(block("ts", code), { theme });
    const actual = [
      ...out.matchAll(/<span data-line="">(.*?)<\/span>(?=\n<span data-line|<\/code>)/gs),
    ].map(([, line]) =>
      [
        ...line!.matchAll(
          /<span style="--shiki-light:(#\w+);--shiki-dark:\1[^"]*"[^>]*>(.*?)<\/span>/g,
        ),
      ]
        .flatMap(([, colour, text]) => [...decode(text!)].filter((c) => c.trim()).map(() => colour))
        .join(" "),
    );
    expect(actual).toEqual(expected);
    expect(out).toMatch(/--shiki-dark:#888888;font-style:italic"[^>]*>\s*\/\/ c/);
    expect(out).toContain("font-weight:bold;text-decoration:underline");
    expect(out).not.toContain("--shiki-light-font-style");
  });

  it("keeps whitespace before an underlined token out of it, as Shiki does", async () => {
    const theme = {
      name: "underlined",
      type: "light" as const,
      colors: { "editor.foreground": "#000000", "editor.background": "#ffffff" },
      tokenColors: [
        { scope: "keyword", settings: { foreground: "#ff0000", fontStyle: "underline" } },
      ],
    };
    const code = "function f() {\n  return 1\n}";
    const shiki = await createHighlighter({
      themes: [{ ...theme, settings: theme.tokenColors }],
      langs: ["ts"],
    });
    // the tokens' text on the line with `return`
    const pieces = (html: string) =>
      [
        ...html
          .split("\n")
          .find((l) => l.includes("return"))!
          .matchAll(/<span[^>]*>([^<]*)(?=<)/g),
      ]
        .map(([, t]) => t)
        .filter(Boolean);
    const expected = pieces(
      shiki.codeToHtml(code, { lang: "ts", theme: "underlined", tokenizeTimeLimit: 0 }),
    );
    // the indent a plain span of its own
    expect(expected).toEqual(["  ", "return", " 1"]);
    const out = await render(block("ts", code), { theme });
    expect(pieces(out)).toEqual(expected);
    expect(out).toContain('<span data-line=""><span>  </span><span style=');
  });

  it("ignores the removed engine and tokens options, with a warning for each", async () => {
    const warn = vi.spyOn(console, "warn").mockImplementation(() => {});
    try {
      const out = await render(block("ts", "const a = 1;"), { engine: "shiki", tokens: "rich" });
      expect(out).toContain("--shiki-light:#d73a49");
      const messages = warn.mock.calls.map(([m]) => String(m));
      expect(messages.some((m) => m.includes('"engine" option was removed'))).toBe(true);
      expect(messages.some((m) => m.includes('"tokens" option was removed'))).toBe(true);
    } finally {
      warn.mockRestore();
    }
  });

  it("warns that Shiki transformers are ignored", async () => {
    const warn = vi.spyOn(console, "warn").mockImplementation(() => {});
    try {
      const transformer = { name: "mine", span: vi.fn() };
      const out = await render(block("ts", "const a = 1;"), { transformers: [transformer] });
      expect(out).toContain("--shiki-light:#d73a49");
      expect(transformer.span).not.toHaveBeenCalled();
      expect(warn.mock.calls.map(([m]) => String(m)).join("\n")).toContain(
        "the `transformers` option (Shiki transformers) is ignored",
      );
    } finally {
      warn.mockRestore();
    }
  });

  it("highlights fences in a Markdown block whether or not another page loaded their language", async () => {
    // languages no other test here loads (and that the Markdown grammar embeds): the block alone
    // must load them
    const out = await render(
      block(
        "md",
        "# T\n\n```erlang\n-module(m).\n```\n\n````markdown\n~~~ clojure\n(defn f [] 1)\n~~~\n````",
      ),
    );
    const typeOf = (text: string) =>
      new RegExp(`data-token-type="(\\w+)">\\s*${text}<`).exec(out)?.[1];
    expect(typeOf("module")).toBe("keyword");
    // a fence in a fence
    expect(typeOf("defn")).toBe("keyword");
  });

  it("ships the token colours in Quartz's base layer: Obsidian's variable, else the theme's", () => {
    const css = SyntaxHighlighting({ clipboard: false }).externalResources!({} as never)?.css ?? [];
    expect(css).toHaveLength(1);
    const content = "content" in css[0]! ? css[0]!.content : "";
    expect(content.startsWith("@layer quartz-base {")).toBe(true);
    expect(content).toContain("color: var(--code-keyword, var(--shiki-light));");
    expect(content).toContain(
      '[saved-theme="dark"] code[data-theme*=" "] [data-token-type="regexp"]',
    );
    expect(content).toContain("color: var(--code-important, var(--shiki-dark));");
  });
});

describe("token types", () => {
  const cases: Array<[string, string]> = [
    ["source.ts comment.line.double-slash.ts", "comment"],
    ["source.ts comment.block.documentation.ts storage.type.class.jsdoc", "comment"],
    ["source.ts string.quoted.double.ts", "string"],
    ["source.ts string.quoted.double.ts punctuation.definition.string.begin.ts", "string"],
    ["source.ts string.regexp.ts", "regexp"],
    ["source.ts meta.var.expr.ts storage.type.ts", "keyword"],
    ["source.ts keyword.control.flow.ts", "keyword"],
    ["source.ts keyword.operator.assignment.ts", "operator"],
    ["source.ts keyword.operator.new.ts", "keyword"],
    ["source.ts constant.numeric.decimal.ts", "value"],
    ["source.ts constant.language.boolean.true.ts", "value"],
    ["source.ts meta.function.ts entity.name.function.ts", "function"],
    ["source.ts meta.type.annotation.ts entity.name.type.ts", "function"],
    ["source.ts meta.parameters.ts variable.parameter.ts", "property"],
    ["source.json meta.structure.dictionary.json support.type.property-name.json", "property"],
    ["text.html.basic meta.tag entity.name.tag.html", "tag"],
    ["text.html.basic meta.tag entity.other.attribute-name.html", "string"],
    ["source.css meta.selector.css entity.name.tag.css", "string"],
    // attribute values: Obsidian colours Prism's attr-value as a function
    [
      "text.html.basic meta.tag.inline.a.start.html meta.attribute.href.html string.quoted.double.html",
      "function",
    ],
    [
      "text.html.basic meta.tag.inline.a.start.html meta.attribute.href.html string.quoted.double.html punctuation.definition.string.begin.html",
      "punctuation",
    ],
    ["source.tsx meta.tag.tsx meta.tag.attributes.tsx string.quoted.double.tsx", "function"],
    ["text.html.markdown markup.heading.markdown entity.name.section.markdown", "important"],
    ["source.ts meta.brace.round.ts", "punctuation"],
    ["source.ts meta.brace.square.ts", "punctuation"],
    // a decorator's call isn't all function
    ["source.ts meta.decorator.ts meta.brace.round.ts", "punctuation"],
    ["source.ts meta.decorator.ts meta.objectliteral.ts meta.object.member.ts", "normal"],
    // all of a regular expression
    ["source.ts string.regexp.ts punctuation.definition.string.begin.ts", "regexp"],
    ["source.ts string.regexp.ts keyword.operator.quantifier.regexp", "regexp"],
    ["source.ts string.regexp.ts keyword.other.ts", "regexp"],
    ["source.ts string.regexp.ts constant.other.character-class.set.regexp", "regexp"],
    // but code embedded in one (Ruby)
    [
      "source.ruby string.regexp.interpolated.ruby meta.embedded.line.ruby variable.other.ruby",
      "normal",
    ],
    [
      "source.json meta.structure.dictionary.json string.json support.type.property-name.json punctuation.support.type.property-name.begin.json",
      "property",
    ],
    [
      "source.ts meta.class.ts meta.field.declaration.ts meta.definition.property.ts variable.object.property.ts",
      "property",
    ],
    ["source.python meta.member.access.python meta.attribute.python", "property"],
    [
      "source.python meta.fstring.python constant.character.format.placeholder.other.python",
      "punctuation",
    ],
    [
      "source.python string.quoted.single.python constant.character.format.placeholder.other.python",
      "string",
    ],
    ["source.css meta.property-list.css variable.css", "property"],
    ["source.css meta.property-list.css meta.property-name.css", "property"],
    ["source.shell meta.expression.assignment.shell variable.other.assignment.shell", "property"],
    [
      "source.shell string.quoted.double.shell punctuation.definition.variable.shell variable.other.normal.shell",
      "property",
    ],
    ["source.ts punctuation.terminator.statement.ts", "punctuation"],
    [
      "source.ts string.template.ts meta.template.expression.ts variable.other.readwrite.ts",
      "normal",
    ],
    ["source.ts variable.other.readwrite.ts", "normal"],
    ["", "normal"],
  ];
  it.each(cases)("%s → %s", (scopes, type) => {
    expect(tokenTypeOf(scopes)).toBe(type);
  });

  it("colours HTML attribute values as Obsidian does (value function, quotes punctuation)", async () => {
    await loadLanguages(["html"]);
    const tokens = scopeTokenizerFor("html")!('<a href="x.html" class=big>t</a>');
    const typeOf = (text: string) => tokenTypeOf(tokens.find((t) => t.content === text)!.scopes);
    expect(typeOf("href")).toBe("string");
    expect(typeOf("x.html")).toBe("function");
    expect(typeOf("big")).toBe("function");
  });

  it("gives a regular expression one type, delimiters, quantifiers and flags too", async () => {
    await loadLanguages(["ts"]);
    const tokens = scopeTokenizerFor("ts")!("const re = /ab+c[d-f]?/gi;");
    const regex = tokens.filter((t) => t.scopes.includes("string.regexp"));
    expect(
      regex
        .map((t) => t.content)
        .join("")
        .trim(),
    ).toBe("/ab+c[d-f]?/gi");
    expect(new Set(regex.map((t) => tokenTypeOf(t.scopes)))).toEqual(new Set(["regexp"]));
  });
});

describe("embedded blocks", () => {
  it("finds fenced blocks and the languages the Markdown grammar embeds for them", async () => {
    await loadLanguages(["markdown", "asciidoc"]);
    const md = [
      "```python title=x",
      "a",
      "```",
      "~~~~ {.rust}",
      "```not-a-fence",
      "~~~~",
      "```",
      "no language",
      "```",
      "````md",
      "```js",
      "x",
      "```",
      "````",
      // Markdown's names, not Fire Opal's: `rpy` is Python there, `pl` Perl
      "```rpy",
      "y",
      "```",
      "```pl",
      "z",
      "```",
    ].join("\n");
    // `{.rust}` is a fence the grammar doesn't highlight; `md` embeds Markdown, fences and all
    expect(embeddedBlocks(md, "markdown")).toEqual([
      { langs: ["python"], code: "a" },
      { langs: ["markdown"], code: "```js\nx\n```" },
      { langs: ["python"], code: "y" },
      { langs: ["perl"], code: "z" },
    ]);
  });

  it("finds AsciiDoc's source blocks", async () => {
    await loadLanguages(["asciidoc"]);
    const adoc = "[source,python]\n----\nx = 1\n----\n[source, ruby]\n----\n----";
    expect(embeddedBlocks(adoc, "asciidoc").map((b) => b.langs)).toEqual([["python"], ["ruby"]]);
  });
});

describe("colours", () => {
  // Fire Opal runs Shiki's grammars and resolves themes as Shiki does: every character gets the
  // colour Shiki gives it, in both themes (but whitespace, which goes with the next token here).
  // Fire Opal has Shiki 4.7's grammars; the workspace may test with an older Shiki
  const samples: Array<[BundledLanguage, string]> = [
    ["ts", "export function f<T>(x: T, n = 2): T[] {\n  return [x, `${n}`, /a+/g] as T[]; // c\n}"],
    ["python", 'def f(x: int = 1) -> str:\n    """doc"""\n    return f"{x!r}"  # c'],
    ["rust", 'fn main() { let v: Vec<String> = vec![1, 2]; println!("{:?}", v); }'],
    ["html", '<a href="x" class=y>t &amp; <b>b</b></a>\n<script>let a = 1;</script>'],
    ["css", ".a > b:hover { color: #fff !important; margin: 0 auto; }"],
    ["bash", 'for f in *.md; do echo "$f" | grep -v x; done'],
    ["yaml", "a: 1\nb: [x, 'y']\n# c"],
  ];
  it("are Shiki's for GitHub light and dark", async () => {
    const shiki = await createHighlighter({
      themes: ["github-light", "github-dark"],
      langs: samples.map(([l]) => l),
    });
    for (const [lang, code] of samples) {
      const expected: string[] = [];
      for (const line of shiki.codeToTokens(code, {
        lang,
        themes: { light: "github-light", dark: "github-dark" },
        defaultColor: false,
        tokenizeTimeLimit: 0,
      }).tokens) {
        for (const t of line)
          for (const c of t.content)
            if (c.trim())
              expected.push(`${t.htmlStyle?.["--shiki-light"]}/${t.htmlStyle?.["--shiki-dark"]}`);
        expected.push("\n");
      }
      const out = await render(block(lang, code));
      const actual: string[] = [];
      const lineRe = /<span data-line="">(.*?)<\/span>(?=\n<span data-line|<\/code>)/gs;
      for (const [, line] of out.matchAll(lineRe)) {
        for (const [, light, dark, text] of line!.matchAll(
          /<span style="--shiki-light:(#\w+);--shiki-dark:(#\w+)"[^>]*>(.*?)<\/span>/g,
        ))
          for (const c of decode(text!))
            if (c.trim()) actual.push(`${light}/${dark}`.toUpperCase());
        actual.push("\n");
      }
      expect(actual.join(" "), lang).toBe(expected.join(" ").toUpperCase());
    }
  });
});

function decode(s: string): string {
  return s
    .replace(/&#x3C;/g, "<")
    .replace(/&#x26;/g, "&")
    .replace(/&#x22;/g, '"')
    .replace(/&amp;/g, "&")
    .replace(/&lt;/g, "<");
}
