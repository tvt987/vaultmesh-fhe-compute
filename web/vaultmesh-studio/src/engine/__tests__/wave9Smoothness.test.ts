import { readFileSync } from "node:fs";
import { join, resolve } from "node:path";
import { describe, expect, it } from "vitest";
import {
  clampFrameDelta,
  createFpsWindow,
  expDampAlpha,
  isEditableTarget,
  recordFpsFrame,
  resolveStudioShortcut,
  shouldRunRenderLoop
} from "../../utils/studioMotion";

const SRC_ROOT = join(resolve(process.cwd()), "src");

describe("Wave 9 60/120Hz FHE Tower Lifecycle & VIP Shortcuts (VaultMesh FHE)", () => {
  it("enforces visibilitychange, IntersectionObserver, reduced-motion, and full scene disposal in 3D Stage Runtime", () => {
    const runtimeCode = readFileSync(join(SRC_ROOT, "graphics", "studioStageRuntime.ts"), "utf8");
    expect(runtimeCode).toContain("visibilitychange");
    expect(runtimeCode).toContain("document.hidden");
    expect(runtimeCode).toContain("IntersectionObserver");
    expect(runtimeCode).toContain("prefers-reduced-motion: reduce");
    expect(runtimeCode).toContain("Math.exp(");
    expect(runtimeCode).toContain("scene.traverse(");
  });

  it("clamps dt to 0.05s and resets cleanly to 0 on resume", () => {
    expect(clampFrameDelta(2500, null)).toBe(0);
    expect(clampFrameDelta(2516.67, 2500)).toBeCloseTo(0.01667, 4);
    expect(clampFrameDelta(8000, 2500)).toBe(0.05);
    expect(clampFrameDelta(2400, 2500)).toBe(0);
  });

  it("keeps exponential damping invariant between 60Hz and 120Hz refresh rates", () => {
    let h60 = 0;
    for (let i = 0; i < 60; i++) h60 += (1 - h60) * expDampAlpha(4.5, 1 / 60);
    let h120 = 0;
    for (let i = 0; i < 120; i++) h120 += (1 - h120) * expDampAlpha(4.5, 1 / 120);
    expect(Math.abs(h60 - h120)).toBeLessThan(1e-6);
  });

  it("pauses rAF on hidden tab, off-screen viewport, user pause, or reduced motion", () => {
    expect(shouldRunRenderLoop({ hidden: false, inViewport: true, userPaused: false, reducedMotion: false })).toBe(true);
    expect(shouldRunRenderLoop({ hidden: true, inViewport: true, userPaused: false, reducedMotion: false })).toBe(false);
    expect(shouldRunRenderLoop({ hidden: false, inViewport: false, userPaused: false, reducedMotion: false })).toBe(false);
    expect(shouldRunRenderLoop({ hidden: false, inViewport: true, userPaused: true, reducedMotion: false })).toBe(false);
    expect(shouldRunRenderLoop({ hidden: false, inViewport: true, userPaused: false, reducedMotion: true })).toBe(false);
  });

  it("throttles FPS telemetry readout to 500ms windows", () => {
    const win = createFpsWindow(0);
    for (let i = 1; i <= 29; i++) {
      expect(recordFpsFrame(win, i * 16.6667, 500)).toBeNull();
    }
    expect(recordFpsFrame(win, 500, 500)).toBe("60 FPS | 16.7 ms");
  });

  it("routes VIP shortcuts (1-4, Space, R, L, ?) while ignoring editable inputs and enforces CSS smoothness", () => {
    expect(resolveStudioShortcut({ key: "1", target: null }, 4)).toEqual({ type: "tab", index: 0 });
    expect(resolveStudioShortcut({ key: "4", target: null }, 4)).toEqual({ type: "tab", index: 3 });
    expect(resolveStudioShortcut({ key: "5", target: null }, 4)).toBeNull();
    expect(resolveStudioShortcut({ key: " ", code: "Space", target: null }, 4)).toEqual({ type: "togglePlay" });
    expect(resolveStudioShortcut({ key: "r", target: null }, 4)).toEqual({ type: "resetCamera" });
    expect(resolveStudioShortcut({ key: "L", target: null }, 4)).toEqual({ type: "toggleLocale" });
    expect(resolveStudioShortcut({ key: "?", target: null }, 4)).toEqual({ type: "toggleHelp" });
    expect(resolveStudioShortcut({ key: "Escape", target: null }, 4)).toEqual({ type: "closeHelp" });

    expect(isEditableTarget({ tagName: "INPUT" } as unknown as EventTarget)).toBe(true);
    expect(resolveStudioShortcut({ key: "r", target: { tagName: "INPUT" } as unknown as EventTarget }, 4)).toBeNull();
    expect(resolveStudioShortcut({ key: " ", target: { tagName: "TEXTAREA" } as unknown as EventTarget }, 4)).toBeNull();
    expect(resolveStudioShortcut({ key: "l", target: { tagName: "SELECT" } as unknown as EventTarget }, 4)).toBeNull();
    expect(resolveStudioShortcut({ key: "2", target: { isContentEditable: true } as unknown as EventTarget }, 4)).toBeNull();

    const css = readFileSync(join(SRC_ROOT, "styles", "app.css"), "utf8");
    expect(css).toContain("prefers-reduced-motion: reduce");
    expect(css).toContain("overflow-x: clip");
    expect(css).not.toContain("content-visibility: auto");
    expect(css).toContain("overscroll-behavior: contain");
    expect(css).toContain("cubic-bezier(0.22, 1, 0.36, 1)");
  });
});
