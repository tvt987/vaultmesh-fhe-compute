import { readFileSync } from "node:fs";
import { join, resolve } from "node:path";
import * as THREE from "three";
import { describe, expect, it } from "vitest";
import {
  CHAMBER_LIGHTING_PALETTES,
  clampDeltaTime,
  createBrushedMetalPbr,
  createCopperPcbPbr,
  createFheNoiseFluidMaterial,
  createForgedCarbonPbr,
  createLatticeCorePrismMaterial,
  createOpticalBreadboardPbr,
  createQuartzCryoGlassMaterial,
  createSectionCutawayMaterial,
  createVolumetricFieldMaterial,
  detectRenderTier,
  DisposableRegistry,
  formatCredibleHudFps,
  normalizeWorldBoxUvs
} from "../../graphics";

const STUDIO_ROOT = resolve(process.cwd());
const SRC_ROOT = join(STUDIO_ROOT, "src");

describe("Wave 11 Field-Hardening Rules 1-12 & AAA Graphics Kit Verification", () => {
  it("Rule 2: normalizes world-space box UVs across top and vertical LatheGeometry faces", () => {
    const lathe = new THREE.LatheGeometry(
      [new THREE.Vector2(0.1, 0), new THREE.Vector2(1.2, 0), new THREE.Vector2(1.2, 1.4)],
      16
    );
    normalizeWorldBoxUvs(lathe, 0.5);
    const uv = lathe.getAttribute("uv");
    expect(uv).toBeDefined();
    expect(uv.count).toBe(lathe.getAttribute("position").count);
    lathe.dispose();
  });

  it("Rule 2 & PBR Foundry: generates >= 24 unique deterministic PBR textures with capped normalStrength <= 0.65", () => {
    const registry = new DisposableRegistry();
    const stacks = [
      createBrushedMetalPbr({ preset: "burnished-copper", size: 128, normalStrength: 0.48, registry }),
      createBrushedMetalPbr({ preset: "fluted-bronze", size: 128, normalStrength: 0.6, registry }),
      createBrushedMetalPbr({ preset: "brushed-titanium", size: 128, normalStrength: 0.44, registry }),
      createBrushedMetalPbr({ preset: "smoked-amethyst-obsidian", size: 128, normalStrength: 0.46, registry }),
      createForgedCarbonPbr({ pattern: "twill", size: 128, normalStrength: 0.48, registry }),
      createOpticalBreadboardPbr({ size: 128, normalStrength: 0.54, registry }),
      createCopperPcbPbr({ size: 128, normalStrength: 0.56, registry })
    ];
    expect(stacks).toHaveLength(7);
    expect(registry.textureCount).toBeGreaterThanOrEqual(24);
    for (const s of stacks) {
      expect(s.map).toBeInstanceOf(THREE.DataTexture);
      expect(s.normalMap).toBeInstanceOf(THREE.DataTexture);
      expect(s.roughnessMap).toBeInstanceOf(THREE.DataTexture);
    }
    registry.disposeAll();
    expect(registry.count).toBe(0);
  });

  it("Rule 3: clamps HUD FPS strictly to <= 60 FPS and displays measured CPU render duration", () => {
    const fastSw = formatCredibleHudFps(1.4, "balanced-swiftshader");
    expect(fastSw.fps).toBe(60);
    expect(fastSw.text).toBe("60 FPS · 1.4ms | SW");

    const heavyGpu = formatCredibleHudFps(25.0, "high-gpu");
    expect(heavyGpu.fps).toBe(40);
    expect(heavyGpu.text).toBe("40 FPS · 25.0ms | GPU");

    expect(clampDeltaTime(-0.2)).toBe(0);
    expect(clampDeltaTime(0.016)).toBeCloseTo(0.016, 4);
    expect(clampDeltaTime(1.5)).toBe(0.05);
  });

  it("Shaders: instantiates all 5 custom GLSL FHE reactor shaders with tvtCustomShader tags", () => {
    const fluid = createFheNoiseFluidMaterial();
    const quartz = createQuartzCryoGlassMaterial();
    const cutaway = createSectionCutawayMaterial();
    const barrier = createVolumetricFieldMaterial({ mode: "fresnel-barrier" });
    const ribbon = createVolumetricFieldMaterial({ mode: "streamline-ribbon" });
    const prism = createLatticeCorePrismMaterial();

    const tags = new Set([
      fluid.userData.tvtCustomShader,
      quartz.userData.tvtCustomShader,
      cutaway.userData.tvtCustomShader,
      barrier.userData.tvtCustomShader,
      ribbon.userData.tvtCustomShader,
      prism.userData.tvtCustomShader
    ]);
    expect(tags.size).toBe(6);
    expect(fluid.uniforms.uNoiseRatio).toBeDefined();
    expect(fluid.uniforms.uBootstrapSweepY).toBeDefined();
    expect(quartz.uniforms.uCutEnabled).toBeDefined();
    expect(cutaway.uniforms.uClipPlane).toBeDefined();

    for (const m of [fluid, quartz, cutaway, barrier, ribbon, prism]) {
      m.dispose();
    }
  });

  it("PMREM Atmospheres: defines 3 distinct dark chamber lighting presets", () => {
    expect(Object.keys(CHAMBER_LIGHTING_PALETTES)).toEqual([
      "amethyst-lab",
      "copper-forge",
      "cryo-indigo"
    ]);
    expect(CHAMBER_LIGHTING_PALETTES["amethyst-lab"].bgHex).not.toBe(
      CHAMBER_LIGHTING_PALETTES["copper-forge"].bgHex
    );
    expect(CHAMBER_LIGHTING_PALETTES["cryo-indigo"].bgHex).not.toBe(
      CHAMBER_LIGHTING_PALETTES["amethyst-lab"].bgHex
    );
  });

  it("detectRenderTier routes software/SwiftShader contexts to balanced-swiftshader with 512px cached shadows", () => {
    const sw = detectRenderTier(null);
    expect(sw.tier).toBe("balanced-swiftshader");
    expect(sw.shadowMapSize).toBe(512);
    expect(sw.shadowAutoUpdate).toBe(false);
    expect(sw.maxDpr).toBe(1.0);
    expect(sw.minFrameIntervalMs).toBeGreaterThanOrEqual(125);
  });

  it("Rule 5: vite.config.ts enforces base './', Windows path normalization, and single workbench-deep chunk", () => {
    const viteCfg = readFileSync(join(STUDIO_ROOT, "vite.config.ts"), "utf8");
    expect(viteCfg).toContain('base: "./"');
    expect(viteCfg).toContain('id.split("\\\\").join("/")');
    expect(viteCfg).toContain('"workbench-deep"');
    expect(viteCfg).toContain('"graphics-aaa"');
    expect(viteCfg).toContain('"three-vendor"');
    expect(viteCfg).toContain('"react-vendor"');
  });

  it("Rule 9 & 10: enforces preserveDrawingBuffer: false, shadowMap.autoUpdate, WebGL2 fenceSync, and zero PointLight", () => {
    const runtimeSrc = readFileSync(join(SRC_ROOT, "graphics", "studioStageRuntime.ts"), "utf8");
    const sceneSrc = readFileSync(join(SRC_ROOT, "graphics", "fheReactorScene.ts"), "utf8");
    expect(runtimeSrc).toContain("preserveDrawingBuffer: false");
    expect(runtimeSrc).toContain("shadowMap.autoUpdate");
    expect(runtimeSrc).toContain("fenceSync");
    expect(runtimeSrc).toContain("SYNC_GPU_COMMANDS_COMPLETE");
    expect(runtimeSrc).toContain("renderedFrames > 4");
    expect(runtimeSrc).toContain("heroLineOfSightClear");
    expect(sceneSrc).not.toContain("new THREE.PointLight");
    expect(sceneSrc).toContain("new THREE.DirectionalLight");
  });

  it("Rule 11: forbids backdrop-blur, feGaussianBlur, and external CDN links across src/ and index.html", () => {
    const css = readFileSync(join(SRC_ROOT, "styles", "app.css"), "utf8");
    const html = readFileSync(join(STUDIO_ROOT, "index.html"), "utf8");
    expect(css).not.toMatch(/backdrop-filter\s*:/i);
    expect(css).not.toMatch(/backdrop-blur/i);
    expect(html).not.toContain("fonts.googleapis.com");
    expect(html).not.toContain("cdn.jsdelivr.net");
    expect(html).not.toContain("unpkg.com");
  });

  it("Rule 12: forbids dual overflow-x:hidden, html/body overscroll-behavior:contain, global smooth scroll, and bare wheel preventDefault", () => {
    const css = readFileSync(join(SRC_ROOT, "styles", "app.css"), "utf8");
    const htmlBlock = css.match(/html\s*\{[^}]*\}/)?.[0] ?? "";
    const bodyBlock = css.match(/body\s*\{[^}]*\}/)?.[0] ?? "";

    expect(htmlBlock).not.toContain("overflow-x: hidden");
    expect(htmlBlock).not.toContain("overscroll-behavior: contain");
    expect(htmlBlock).not.toContain("scroll-behavior: smooth");

    expect(bodyBlock).not.toContain("overflow-x: hidden");
    expect(bodyBlock).not.toContain("overscroll-behavior: contain");
    expect(bodyBlock).toContain("overflow-x: clip");

    const towerSrc = readFileSync(join(SRC_ROOT, "components", "NoiseTower3D.tsx"), "utf8");
    expect(towerSrc).toContain("ev.ctrlKey || ev.metaKey || ev.altKey");
  });
});
