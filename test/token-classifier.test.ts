import { describe, expect, it } from "vitest";
import type { CodeToHastOptions } from "shiki";
import { createHighlighter } from "shiki";
import { tokenClassifierTransformer } from "../src/token-classifier";

const preprocess = (options: Partial<CodeToHastOptions>) => {
  const transformer = tokenClassifierTransformer();
  transformer.preprocess!.call({} as never, "const a = 1;", options as CodeToHastOptions);
  return options;
};

describe("token classifier", () => {
  it("asks Shiki for scopes, with no tokenize time limit", () => {
    // With explanations Shiki tokenizes each line twice; a time limit can stop only the first
    // pass (which also compiles the grammar) on a busy machine, and the passes then disagree:
    // Shiki throws and the block is shown as plain text.
    expect(preprocess({})).toMatchObject({ includeExplanation: "scopeName", tokenizeTimeLimit: 0 });
  });

  it("keeps a time limit that was set", () => {
    expect(preprocess({ tokenizeTimeLimit: 2000 }).tokenizeTimeLimit).toBe(2000);
  });

  it("classifies tokens and keeps Shiki's colours with a fresh grammar", async () => {
    const highlighter = await createHighlighter({
      themes: ["github-light", "github-dark"],
      langs: ["ts"],
    });
    try {
      const html = highlighter.codeToHtml("const a = 1;", {
        lang: "ts",
        themes: { light: "github-light", dark: "github-dark" },
        defaultColor: false,
        transformers: [tokenClassifierTransformer()],
      });
      expect(html).toContain("--shiki-light");
      expect(html).toContain('data-token-type="keyword"');
    } finally {
      highlighter.dispose();
    }
  });
});
