import { defineConfig } from "vitest/config";
export default defineConfig({
  esbuild: { jsx: "automatic" },
  test: {
    include: ["apps/**/*.test.{ts,tsx}"],
    environment: "node",
    env: { NODE_ENV: "test" },
  },
});
