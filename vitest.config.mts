import { fileURLToPath } from "node:url";
import { defineConfig } from "vitest/config";

export default defineConfig({
  resolve: {
    alias: {
      "@": fileURLToPath(new URL(".", import.meta.url)),
    },
  },
  test: {
    environment: "node",
    include: ["**/*.test.ts"],
    // .claude/ holds agents' worktrees: other checkouts, with their own tests
    exclude: ["node_modules/**", ".next/**", ".open-next/**", ".claude/**"],
  },
});
