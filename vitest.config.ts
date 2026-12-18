import { defineConfig } from "vitest/config";
import { isRehypePrettyCode, patchRehypePrettyCode } from "./scripts/rehype-pretty-code-patch";

export default defineConfig({
  // the same rehype-pretty-code the bundle has (see tsup.config.ts)
  plugins: [
    {
      name: "rehype-pretty-code-patch",
      enforce: "pre",
      transform(code, id) {
        return isRehypePrettyCode(id.split("?")[0]!) ? patchRehypePrettyCode(code) : undefined;
      },
    },
  ],
  test: {
    // rehype-pretty-code must go through the transform above, not Node's own loader
    server: { deps: { inline: ["rehype-pretty-code"] } },
    environment: "node",
    include: ["test/**/*.test.ts"],
    passWithNoTests: true,
    reporters: ["default"],
  },
});
