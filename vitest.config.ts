import { defineConfig } from "vitest/config";
import path from "node:path";

export default defineConfig({
  resolve: {
    alias: {
      "@": path.resolve(__dirname, "./src"),
    },
  },

  test: {
    include: ["src/**/*.{test,spec}.{ts,tsx}"],

    exclude: ["node_modules/**", ".next/**", ".trunk/**", "coverage/**"],

    environment: "node",
    pool: "forks",
    maxWorkers: 2,
  },
});
