import { describe, expect, it } from "vitest";
import {
  parseInlineTokens,
  parseMarkdownDocument,
  PROJECT_DOCS
} from "../../docs/projectDocsData";

const FORBIDDEN_EMOJI_OR_DINGBAT = /[\u{1F300}-\u{1FAFF}\u2600-\u27BF]/u;
const FORBIDDEN_EXTENDED_PICTOGRAPHIC = /\p{Extended_Pictographic}/u;
const FORBIDDEN_HTML_TAGS = /<(script|iframe|object|embed|style|img|svg|form)\b/i;

describe("Wave 18 Standalone Project Documentation Dossier & Pure JSX Markdown Parser", () => {
  it("loads all 4 separate standalone markdown documents non-empty with sequential tab indices", () => {
    expect(PROJECT_DOCS).toHaveLength(4);
    expect(PROJECT_DOCS.map((d) => d.tabIndex)).toEqual([0, 1, 2, 3]);
    expect(PROJECT_DOCS.map((d) => d.filename)).toEqual([
      "docs/01-project-overview.md",
      "docs/02-user-guide.md",
      "docs/03-tech-architecture.md",
      "docs/04-engineering-skills.md"
    ]);

    for (const doc of PROJECT_DOCS) {
      expect(doc.content.trim().length).toBeGreaterThan(1500);
      expect(doc.labels.en.tab.length).toBeGreaterThan(3);
      expect(doc.labels.vi.tab.length).toBeGreaterThan(3);
    }
  });

  it("grounds all 4 documents in factual VaultMesh FHE Compute architecture and required bilingual sections", () => {
    const [overview, userGuide, techArch, skills] = PROJECT_DOCS;

    expect(overview.content).toContain("Ring-LWE");
    expect(overview.content).toContain("serverSawPlaintext");
    expect(overview.content).toContain("Cryo-Laser Bootstrapping Emitter Arms");
    expect(overview.content).not.toContain("Privacy Cryptography Engineer");
    expect(overview.content).toContain("0.5 + 0.197z - 0.004z^3");

    expect(userGuide.content).toContain("Blind Encrypt");
    expect(userGuide.content).toContain("Homomorphic Op");
    expect(userGuide.content).toContain("Bootstrap Scrub");
    expect(userGuide.content).toContain("Zero-Exposure");
    expect(userGuide.content).toContain("Cutaway");

    expect(techArch.content).toContain("React 18.3.1");
    expect(techArch.content).toContain("Three.js 0.170.0");
    expect(techArch.content).toContain(".NET 10");
    expect(techArch.content).toContain("fenceSync");
    expect(techArch.content).toContain("tvt:pause-bg-webgl");
    expect(techArch.content).toContain("PointLight");

    expect(skills.content).toContain("golden_vectors.json");
    expect(skills.content).toContain("OpenFHE");
    expect(skills.content).toContain("Microsoft SEAL");
    expect(skills.content).toContain("ci-and-deploy.yml");
  });

  it("contains zero forbidden UI emojis, dingbats, or raw HTML injection tags across all 4 docs", () => {
    for (const doc of PROJECT_DOCS) {
      expect(FORBIDDEN_EMOJI_OR_DINGBAT.test(doc.content), `Emoji/dingbat in ${doc.filename}`).toBe(false);
      expect(FORBIDDEN_EXTENDED_PICTOGRAPHIC.test(doc.content), `Pictographic in ${doc.filename}`).toBe(false);
      expect(FORBIDDEN_HTML_TAGS.test(doc.content), `Forbidden HTML tag in ${doc.filename}`).toBe(false);
    }
  });

  it("parses headings, section anchors, tables, lists, and fenced code blocks cleanly for all 4 docs", () => {
    for (const doc of PROJECT_DOCS) {
      const parsed = parseMarkdownDocument(doc.content);
      expect(parsed.blocks.length).toBeGreaterThan(10);
      expect(parsed.sections.length).toBeGreaterThanOrEqual(4);

      const blockTypes = new Set(parsed.blocks.map((b) => b.type));
      expect(blockTypes.has("heading")).toBe(true);
      expect(blockTypes.has("table")).toBe(true);
      expect(blockTypes.has("paragraph")).toBe(true);

      const uniqueIds = new Set(parsed.sections.map((s) => s.id));
      expect(uniqueIds.size).toBe(parsed.sections.length);
    }

    const techParsed = parseMarkdownDocument(PROJECT_DOCS[2].content);
    expect(techParsed.blocks.some((b) => b.type === "code-block")).toBe(true);
  });

  it("parses inline code, bold, italic, and sanitizes unsafe link schemes", () => {
    const tokens = parseInlineTokens(
      "Use `CKKS` with **128-bit** *security*, [Safe](https://example.com) and [Bad](javascript:alert(1))."
    );
    expect(tokens.some((t) => t.type === "code" && t.value === "CKKS")).toBe(true);
    expect(tokens.some((t) => t.type === "strong" && t.value === "128-bit")).toBe(true);
    expect(tokens.some((t) => t.type === "em" && t.value === "security")).toBe(true);
    expect(tokens.some((t) => t.type === "link" && t.href === "https://example.com")).toBe(true);
    expect(tokens.some((t) => t.type === "link" && t.href.includes("javascript:"))).toBe(false);
  });
});
