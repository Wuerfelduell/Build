import { defineConfig } from "vitest/config";

// Solvability tests brew whole rings; on a slow laptop or a busy CI box they need more than 5 s.
export default defineConfig({ test: { testTimeout: 30000 } });
