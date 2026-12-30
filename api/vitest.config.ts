import tsconfigPaths from "vite-tsconfig-paths";
import { defineConfig } from "vitest/config";

export default defineConfig({
    plugins: [tsconfigPaths()],
    test: {
        include: ["src/**/*.spec.ts"],
        reporters: ["default", "junit"],
        outputFile: { junit: "./junit.xml" },
    },
});
