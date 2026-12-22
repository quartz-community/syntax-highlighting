import { loadLanguages } from "fire-opal";
import type { Element, Root, RootContent } from "hast";

/**
 * Languages whose grammars highlight a fenced block (```` ```python ````) in the fence's language,
 * if that language is loaded, and as plain text otherwise. rehype-pretty-code loads only the page's
 * own code block languages, so a Markdown block's Python fence would be highlighted or not
 * depending on whether another page had loaded Python in the same worker first.
 */
const FENCED = new Set(["markdown", "mdx", "mdc", "asciidoc"]);
/** How deep fences are followed: a Markdown block in a Markdown block in a Markdown block. */
const DEPTH = 3;

const OPEN = /^ {0,3}(`{3,}|~{3,})[ \t]*([^\n]*)$/;
/** AsciiDoc's source block: `[source,python]` (its listing follows). */
const ASCIIDOC_SOURCE = /^\[source,[ \t]*([^\],\s]+)/;

interface Block {
  lang: string;
  code: string;
}

/** A fence's language, as the Markdown grammar reads its info string (`python`, `{.python}`). */
function fenceLanguage(info: string): string | undefined {
  return /^\{?\.?([^\s:,{}?`]+)/.exec(info.trim())?.[1];
}

/** The fenced blocks (and AsciiDoc source blocks) in a block of `id`'s code. */
export function embeddedBlocks(code: string, id: string): Block[] {
  const lines = code.split(/\r\n?|\n/);
  const out: Block[] = [];
  for (let i = 0; i < lines.length; i++) {
    const line = lines[i]!;
    if (id === "asciidoc") {
      const source = ASCIIDOC_SOURCE.exec(line);
      if (source) out.push({ lang: source[1]!, code: "" });
    }
    const open = OPEN.exec(line);
    if (!open) continue;
    const [, fence, info] = open;
    // a backtick fence's info string has no backtick
    if (fence![0] === "`" && info!.includes("`")) continue;
    const close = new RegExp(`^ {0,3}${fence![0] === "`" ? "`" : "~"}{${fence!.length},}[ \\t]*$`);
    let end = i + 1;
    while (end < lines.length && !close.test(lines[end]!)) end++;
    const lang = fenceLanguage(info!);
    if (lang) out.push({ lang, code: lines.slice(i + 1, end).join("\n") });
    i = end;
  }
  return out;
}

/** `<pre><code class="language-…">` blocks: their language and code. */
function codeBlocks(tree: Root): Block[] {
  const out: Block[] = [];
  const walk = (node: Root | Element): void => {
    for (const child of node.children as RootContent[]) {
      if (child.type !== "element") continue;
      if (child.tagName === "pre") {
        const code = child.children.find(
          (c): c is Element => c.type === "element" && c.tagName === "code",
        );
        const className = code?.properties.className;
        const lang = Array.isArray(className)
          ? className.find((c) => String(c).startsWith("language-"))
          : undefined;
        const text = code?.children[0];
        if (lang && text?.type === "text")
          out.push({ lang: String(lang).slice("language-".length), code: text.value });
        continue;
      }
      walk(child);
    }
  };
  walk(tree);
  return out;
}

/** A language's id, loading it (a language that fails to load is reported by rehype-pretty-code). */
async function load(lang: string): Promise<string | undefined> {
  try {
    return (await loadLanguages([lang]))[0];
  } catch {
    return undefined;
  }
}

/**
 * Loads the languages of the fences in the page's Markdown (MDX, MDC, AsciiDoc) code blocks, and of
 * the fences in those, up to `DEPTH` levels deep, so that how such a block is highlighted depends
 * only on its code.
 */
export async function loadEmbeddedLanguages(tree: Root): Promise<void> {
  let blocks = codeBlocks(tree);
  for (let depth = 0; depth <= DEPTH && blocks.length > 0; depth++) {
    const ids = await Promise.all(blocks.map((b) => load(b.lang)));
    const next: Block[] = [];
    blocks.forEach((b, i) => {
      const id = ids[i];
      if (id !== undefined && FENCED.has(id)) next.push(...embeddedBlocks(b.code, id));
    });
    blocks = next;
  }
}
