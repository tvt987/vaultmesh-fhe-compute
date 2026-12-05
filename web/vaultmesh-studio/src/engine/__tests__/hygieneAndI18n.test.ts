import { readdirSync, readFileSync, statSync } from "node:fs";
import { join, resolve } from "node:path";
import { describe, expect, it } from "vitest";
import { TRANSLATIONS } from "../../i18n/translations";

const STUDIO_ROOT = resolve(process.cwd());
const SRC_ROOT = join(STUDIO_ROOT, "src");

function listSourceFiles(dir: string): string[] {
  const results: string[] = [];
  for (const entry of readdirSync(dir)) {
    const full = join(dir, entry);
    const stat = statSync(full);
    if (stat.isDirectory()) {
      if (entry === "__tests__") continue;
      results.push(...listSourceFiles(full));
    } else if (/\.(ts|tsx|css)$/.test(entry)) {
      results.push(full);
    }
  }
  return results;
}

describe("VaultMesh Studio Security, OWASP CSP, Zero-Emoji & Bilingual Hygiene", () => {
  it("keeps EN and VI translation keys 100% symmetric and non-empty", () => {
    const enKeys = Object.keys(TRANSLATIONS.en).sort();
    const viKeys = Object.keys(TRANSLATIONS.vi).sort();
    expect(viKeys).toEqual(enKeys);
    for (const key of enKeys) {
      const enVal = TRANSLATIONS.en[key as keyof typeof TRANSLATIONS.en];
      const viVal = TRANSLATIONS.vi[key as keyof typeof TRANSLATIONS.vi];
      expect(enVal).toBeTruthy();
      expect(viVal).toBeTruthy();
    }
  });

  it("contains zero emoji codepoints in EN/VI UI strings", () => {
    const emojiPattern = /\p{Extended_Pictographic}/u;
    const allStrings = [
      ...Object.values(TRANSLATIONS.en).flat(),
      ...Object.values(TRANSLATIONS.vi).flat()
    ];
    for (const s of allStrings) {
      expect(emojiPattern.test(String(s))).toBe(false);
    }
  });

  it("has zero innerHTML, dangerouslySetInnerHTML, eval, or new Function in production src", () => {
    const files = listSourceFiles(SRC_ROOT);
    expect(files.length).toBeGreaterThan(8);
    const forbidden = /\b(innerHTML|outerHTML|dangerouslySetInnerHTML|eval\s*\(|new\s+Function\s*\()/;
    for (const file of files) {
      const content = readFileSync(file, "utf8");
      expect(forbidden.test(content), `Forbidden SAST sink in ${file}`).toBe(false);
    }
  });

  it("enforces strict OWASP Content-Security-Policy meta tag in index.html", () => {
    const html = readFileSync(join(STUDIO_ROOT, "index.html"), "utf8");
    expect(html).toContain('http-equiv="Content-Security-Policy"');
    expect(html).toContain("object-src 'none'");
    expect(html).toContain("default-src 'self'");
    expect(html).not.toContain("'unsafe-eval'");
  });

  it("mounts Three.js canvas via replaceChildren() and provides SVG fallback", () => {
    const towerSrc = readFileSync(join(SRC_ROOT, "components", "NoiseTower3D.tsx"), "utf8");
    const runtimeSrc = readFileSync(join(SRC_ROOT, "graphics", "studioStageRuntime.ts"), "utf8");
    expect(runtimeSrc).toContain("replaceChildren(");
    expect(towerSrc).toContain("webglFailed");
    expect(towerSrc).toContain("<svg");
  });

  it("lazy-loads 3D hero stage and deferred workbench-deep chunk via React.lazy and Suspense", () => {
    const appSrc = readFileSync(join(SRC_ROOT, "App.tsx"), "utf8");
    expect(appSrc).toContain("lazy(");
    expect(appSrc).toContain("<Suspense");
    expect(appSrc).toContain("DeepWorkbenchSuite");
  });
});
