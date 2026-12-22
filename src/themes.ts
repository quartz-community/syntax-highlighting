import type { TextmateTheme } from "fire-opal";
// Shiki's themes (@shikijs/themes), each a chunk of its own loaded by name: no Shiki code
import { bundledThemes } from "shiki/themes";

/** A theme: a Shiki theme's name (`github-light`) or a VS Code / Shiki theme's JSON. */
export type ThemeOption = string | TextmateTheme;

const loaded = new Map<string, Promise<TextmateTheme>>();

/** Shiki's theme of that name (`github-dark`, `nord`, …). */
export function loadNamedTheme(name: string): Promise<TextmateTheme> {
  let theme = loaded.get(name);
  if (!theme) {
    const load = (bundledThemes as Record<string, () => Promise<{ default: unknown }>>)[name];
    if (!load || !Object.hasOwn(bundledThemes, name))
      return Promise.reject(
        new Error(
          `syntax-highlighting: unknown theme "${name}"; use one of Shiki's themes (${Object.keys(bundledThemes).join(", ")}) or a theme's JSON`,
        ),
      );
    theme = load().then((m) => m.default as TextmateTheme);
    loaded.set(name, theme);
  }
  return theme;
}
