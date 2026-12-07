import { defineConfig } from "vitest/config";
import react from "@vitejs/plugin-react";

export default defineConfig({
  base: "./",
  plugins: [react()],
  build: {
    target: "es2022",
    sourcemap: false,
    modulePreload: {
      resolveDependencies(_filename, deps) {
        return deps.filter(
          (dep) =>
            !dep.includes("ProjectDocsDrawer") &&
            !dep.includes("workbench-deep") &&
            !dep.includes("postprocessing") &&
            !dep.includes("three-postprocessing")
        );
      }
    },
    rollupOptions: {
      output: {
        manualChunks(id) {
          const n = id.split("\\").join("/");
          if (
            n.includes("vite/preload-helper") ||
            n.includes("/node_modules/react/") ||
            n.includes("/node_modules/react-dom/") ||
            n.includes("/node_modules/scheduler/") ||
            n.includes("/node_modules/lucide-react/")
          ) {
            return "react-vendor";
          }
          if (
            n.includes("/node_modules/three/examples/jsm/postprocessing/") ||
            n.includes("/node_modules/three/examples/jsm/shaders/")
          ) {
            return "three-postprocessing";
          }
          if (n.includes("/node_modules/three/")) {
            return "three-vendor";
          }
          if (n.includes("/src/components/ProjectDocsDrawer") || n.includes("/src/docs/")) {
            return "ProjectDocsDrawer";
          }
          if (n.includes("/src/graphics/") || n.includes("/src/components/NoiseTower3D")) {
            return "graphics-aaa";
          }
          if (
            n.includes("/src/workbench/") ||
            n.includes("/src/tabs/") ||
            n.includes("/src/components/NoiseGrowthChart") ||
            n.includes("/src/components/SigmoidChart") ||
            n.includes("/src/components/BenchChart") ||
            n.includes("/src/components/SecurityFrontierChart")
          ) {
            return "workbench-deep";
          }
          if (
            n.includes("/src/engine/") ||
            n.includes("/src/engines/") ||
            n.includes("/src/i18n/") ||
            n.includes("/src/utils/")
          ) {
            return "core-engines";
          }
          return undefined;
        }
      }
    }
  },
  test: {
    environment: "node",
    include: ["src/**/*.test.ts"]
  }
});
