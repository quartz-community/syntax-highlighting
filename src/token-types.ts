import { Theme } from "fire-opal";

/**
 * The token types `data-token-type` takes, each named after the Obsidian `--code-*` variable that
 * colours it (`regexp` is coloured with `--code-important`, as Obsidian colours Prism's
 * `.token.regex`). Quartz Themes maps Obsidian themes' Prism rules (`.token.keyword`) onto the
 * same names.
 */
export const TOKEN_TYPES = [
  "normal",
  "comment",
  "string",
  "regexp",
  "keyword",
  "operator",
  "value",
  "important",
  "property",
  "function",
  "tag",
  "punctuation",
] as const;
export type TokenType = (typeof TOKEN_TYPES)[number];

/** The Obsidian variable each token type is coloured with. */
export const TOKEN_VARIABLE: Record<TokenType, string> = {
  normal: "--code-normal",
  comment: "--code-comment",
  string: "--code-string",
  regexp: "--code-important",
  keyword: "--code-keyword",
  operator: "--code-operator",
  value: "--code-value",
  important: "--code-important",
  property: "--code-property",
  function: "--code-function",
  tag: "--code-tag",
  punctuation: "--code-punctuation",
};

/**
 * TextMate scope selectors → token type, after Obsidian's stylesheet: which `--code-*` variable it
 * gives the Prism token for the same code (Prism's `class-name` and `function` → function,
 * `parameter` and `property` → property, `attr-name` and `selector` → string, `constant` → tag, …).
 * They are matched as a theme's rules are: for each scope of a token's stack, outermost first, the
 * most specific selector that matches it sets the type, so the innermost scope that has one wins
 * (`punctuation.definition.string` inside `string` is a string). A selector may name parent scopes
 * (`source.css entity.name.tag`).
 */
const RULES: Array<[selector: string, type: TokenType]> = [
  // strings, and what is part of them
  ["string", "string"],
  ["punctuation.definition.string", "string"],
  ["constant.character.escape", "string"],
  // (all of a regular expression is `regexp`, its delimiters, quantifiers and flags too: see
  // `tokenTypeOf`)
  ["string.regexp", "regexp"],
  // code embedded in a string or another language is code again
  ["meta.embedded", "normal"],
  ["meta.template.expression", "normal"],
  ["source.embedded", "normal"],
  ["punctuation.definition.template-expression", "punctuation"],
  ["punctuation.section.embedded", "punctuation"],
  // a Python f-string's `{` `}` (in other strings, `{}` and `%s` placeholders are string)
  ["meta.fstring constant.character.format.placeholder", "punctuation"],

  // keywords and operators
  ["keyword", "keyword"],
  ["storage", "keyword"],
  ["variable.language", "keyword"],
  ["keyword.operator", "operator"],
  ["keyword.operator.new", "keyword"],
  ["keyword.operator.expression", "keyword"],
  ["keyword.operator.word", "keyword"],
  ["keyword.operator.logical.python", "keyword"],
  ["keyword.operator.sizeof", "keyword"],
  ["storage.type.function.arrow", "operator"],
  ["keyword.other.important", "important"],

  // literal values and constants
  ["constant.numeric", "value"],
  ["constant.language", "value"],
  ["constant.other", "value"],
  ["support.constant", "value"],
  // (not `variable.other.constant`: every `const` binding in JavaScript; Prism leaves it plain)
  ["variable.other.constant.property", "property"],
  ["variable.other.enummember", "value"],
  ["entity.name.constant", "tag"],
  ["constant.other.symbol", "tag"],

  // functions, types and other names
  ["entity.name.function", "function"],
  ["support.function", "function"],
  ["variable.function", "function"],
  ["entity.name.type", "function"],
  ["entity.name.class", "function"],
  ["entity.name.namespace", "function"],
  ["entity.other.inherited-class", "function"],
  ["support.class", "function"],
  ["support.type", "function"],
  ["entity.name.function.decorator", "function"],
  ["meta.attribute.rust", "function"],

  // properties, keys and parameters
  ["variable.parameter", "property"],
  ["variable.other.property", "property"],
  ["variable.other.object.property", "property"],
  // a class field or a type literal's key (TypeScript)
  ["variable.object.property", "property"],
  // Python's `self.x`
  ["meta.attribute.python", "property"],
  ["support.variable.property", "property"],
  ["support.type.property-name", "property"],
  // a JSON key's quotes
  ["punctuation.support.type.property-name", "property"],
  // a CSS property Shiki doesn't know, a custom property (`--x: …`; not `var(--x)`'s, which Prism
  // leaves plain)
  ["meta.property-name", "property"],
  ["variable.css", "property"],
  // a shell variable, set (`X=1`) or used (`$X`, `"${X}"`): Prism's `variable` and `assign-left`
  ["source.shell variable.other", "property"],
  ["meta.object-literal.key", "property"],
  ["entity.name.tag.yaml", "property"],
  ["variable.other.member", "property"],

  // markup and tags
  ["entity.name.tag", "tag"],
  ["source.css entity.name.tag", "string"],
  ["entity.other.attribute-name", "string"],
  // an attribute's value, as Obsidian colours Prism's `attr-value` (`--code-function`); its quotes
  // are punctuation, as in Prism
  ["meta.tag string", "function"],
  ["meta.tag string punctuation.definition.string", "punctuation"],
  // SVG and MathML elements are `meta.element` in HTML's grammar
  ["meta.attribute string", "function"],
  ["meta.attribute string punctuation.definition.string", "punctuation"],
  ["entity.name.section", "important"],
  ["markup.heading", "important"],
  ["markup.bold", "important"],
  ["markup.inserted", "string"],
  ["markup.deleted", "tag"],
  ["markup.changed", "important"],
  ["markup.inline.raw", "value"],
  ["markup.underline.link", "string"],
  ["string.other.link", "string"],

  // punctuation
  ["punctuation", "punctuation"],
  // TypeScript's and JavaScript's `(` `)` `[` `]` (not a decorator's: `meta.decorator` isn't a
  // function)
  ["meta.brace", "punctuation"],
];

/** The rules as a theme whose colours encode the token types (so a theme's matcher applies them). */
const classifier = new Theme({
  settings: [
    { settings: { foreground: colourOf(0) } },
    ...RULES.map(([scope, type]) => ({
      scope,
      settings: { foreground: colourOf(TOKEN_TYPES.indexOf(type)) },
    })),
  ],
});

function colourOf(index: number): string {
  return `#${(index + 1).toString(16).padStart(6, "0")}`;
}

const COMMENT = /(?:^| )comment[. ]|(?:^| )comment$/;
/** A regular expression, and code embedded in one (Ruby's `#{…}`) or in a string around it. */
const REGEXP = /^string\.regexp(?:\.|$)/;
const EMBEDDED =
  /^(?:meta\.embedded|meta\.template\.expression|source\.embedded|punctuation\.section\.embedded|punctuation\.definition\.template-expression)(?:\.|$)/;

/** Whether the innermost of a regular expression and embedded code in the stack is the former. */
function inRegexp(stack: string[]): boolean {
  for (let i = stack.length - 1; i >= 0; i--) {
    if (EMBEDDED.test(stack[i]!)) return false;
    if (REGEXP.test(stack[i]!)) return true;
  }
  return false;
}
const types = new Map<string, TokenType>();

/**
 * The token type of a TextMate scope stack (space-separated, outermost first): the type of its
 * innermost scope that has one; anything inside a comment (JSDoc's tags) is a comment, and anything
 * inside a regular expression (its delimiters, quantifiers and flags, scoped as punctuation,
 * operators and keywords) is `regexp`, as Prism's `regex` token is one colour.
 */
export function tokenTypeOf(scopes: string): TokenType {
  let type = types.get(scopes);
  if (type !== undefined) return type;
  if (COMMENT.test(scopes)) type = "comment";
  else if (scopes.includes("string.regexp") && inRegexp(scopes.split(" "))) type = "regexp";
  else type = TOKEN_TYPES[parseInt(classifier.resolve(scopes).color.slice(1), 16) - 1] ?? "normal";
  types.set(scopes, type);
  return type;
}

/**
 * The stylesheet: each token coloured with its Obsidian variable, falling back to the theme's
 * colour for the mode (`--shiki-light` / `--shiki-dark`). Without an Obsidian theme the variables
 * are undefined, so code has the Shiki theme's colours; with one (Quartz Themes), the theme's.
 * More specific than Quartz's own Shiki rules (`code[data-theme*=" "] span`), which it replaces for
 * classified tokens; a highlighted word (`<mark data-token-type>`) colours its inner span too.
 */
export function tokenTypeStyles(): string {
  const rules: string[] = [];
  for (const [mode, prefix] of [
    ["light", ""],
    ["dark", '[saved-theme="dark"] '],
  ] as const) {
    for (const type of TOKEN_TYPES) {
      const t = `[data-token-type="${type}"]`;
      rules.push(
        `${prefix}code[data-theme*=" "] ${t},\n${prefix}code[data-theme*=" "] mark${t} > span {\n` +
          `  color: var(${TOKEN_VARIABLE[type]}, var(--shiki-${mode}));\n}`,
      );
    }
  }
  return rules.join("\n");
}
