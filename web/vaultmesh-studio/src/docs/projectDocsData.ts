import overviewDoc from "../../docs/01-project-overview.md?raw";
import userGuideDoc from "../../docs/02-user-guide.md?raw";
import techArchDoc from "../../docs/03-tech-architecture.md?raw";
import skillsDoc from "../../docs/04-engineering-skills.md?raw";
import type { Locale } from "../engine/types";

export type ProjectDocId =
  | "overview"
  | "user-guide"
  | "tech-architecture"
  | "engineering-skills";

export interface ProjectDocLocaleCopy {
  readonly tab: string;
  readonly title: string;
  readonly subtitle: string;
}

export interface ProjectDocEntry {
  readonly id: ProjectDocId;
  readonly tabIndex: number;
  readonly code: string;
  readonly filename: string;
  readonly labels: Readonly<Record<Locale, ProjectDocLocaleCopy>>;
  readonly content: string;
}

export const PROJECT_DOCS: readonly ProjectDocEntry[] = [
  {
    id: "overview",
    tabIndex: 0,
    code: "01",
    filename: "docs/01-project-overview.md",
    labels: {
      en: {
        tab: "01 Overview",
        title: "Project Overview",
        subtitle: "Domain Problem, Goals & Wave 18 Living World ROI"
      },
      vi: {
        tab: "01 Tổng Quan",
        title: "Tổng Quan Dự Án",
        subtitle: "Bài Toán Thực Tế, Mục Tiêu & Hệ 3D Sống"
      }
    },
    content: overviewDoc
  },
  {
    id: "user-guide",
    tabIndex: 1,
    code: "02",
    filename: "docs/02-user-guide.md",
    labels: {
      en: {
        tab: "02 User Guide",
        title: "Interactive User Guide",
        subtitle: "3D Reactor Controls, Living World Phases & Workbench"
      },
      vi: {
        tab: "02 Hướng Dẫn",
        title: "Hướng Dẫn Sử Dụng",
        subtitle: "Điều Khiển 3D, Chu Trình 4 Pha & Phòng Lab"
      }
    },
    content: userGuideDoc
  },
  {
    id: "tech-architecture",
    tabIndex: 2,
    code: "03",
    filename: "docs/03-tech-architecture.md",
    labels: {
      en: {
        tab: "03 Tech Stack",
        title: "Tech Stack & Architecture",
        subtitle: ".NET 10, Three.js GLSL, 60 FPS SwiftShader & OWASP CSP"
      },
      vi: {
        tab: "03 Công Nghệ",
        title: "Công Nghệ Bên Trong",
        subtitle: ".NET 10, Shader GLSL, 60 FPS & OWASP CSP"
      }
    },
    content: techArchDoc
  },
  {
    id: "engineering-skills",
    tabIndex: 3,
    code: "04",
    filename: "docs/04-engineering-skills.md",
    labels: {
      en: {
        tab: "04 Skills",
        title: "Engineering Skills Matrix",
        subtitle: "Applied FHE, 3D Graphics, Performance & CI/CD Rigor"
      },
      vi: {
        tab: "04 Kỹ Năng",
        title: "Kỹ Năng Kỹ Thuật",
        subtitle: "Mật Mã Học FHE, Đồ Họa 3D, Hiệu Năng & CI/CD"
      }
    },
    content: skillsDoc
  }
] as const;

export type InlineToken =
  | { readonly type: "text"; readonly value: string }
  | { readonly type: "code"; readonly value: string }
  | { readonly type: "strong"; readonly value: string }
  | { readonly type: "em"; readonly value: string }
  | { readonly type: "link"; readonly label: string; readonly href: string };

export type MarkdownBlock =
  | { readonly type: "heading"; readonly level: 1 | 2 | 3 | 4; readonly id: string; readonly text: string }
  | { readonly type: "paragraph"; readonly text: string }
  | { readonly type: "unordered-list"; readonly items: readonly string[] }
  | { readonly type: "ordered-list"; readonly items: readonly string[] }
  | { readonly type: "code-block"; readonly language: string; readonly code: string }
  | {
      readonly type: "table";
      readonly headers: readonly string[];
      readonly rows: readonly (readonly string[])[];
    }
  | { readonly type: "blockquote"; readonly lines: readonly string[] }
  | { readonly type: "hr" };

export interface MarkdownSectionAnchor {
  readonly id: string;
  readonly level: 2 | 3;
  readonly text: string;
}

export interface ParsedMarkdownDocument {
  readonly blocks: readonly MarkdownBlock[];
  readonly sections: readonly MarkdownSectionAnchor[];
}

function slugifyHeading(text: string, fallbackIndex: number): string {
  const ascii = text
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "");
  return ascii || `section-${fallbackIndex}`;
}

function isTableSeparatorRow(line: string): boolean {
  const trimmed = line.trim();
  if (!trimmed.includes("|")) return false;
  const cells = splitTableRow(trimmed);
  return cells.length > 0 && cells.every((cell) => /^:?-{2,}:?$/.test(cell.trim()));
}

function splitTableRow(line: string): string[] {
  let trimmed = line.trim();
  if (trimmed.startsWith("|")) trimmed = trimmed.slice(1);
  if (trimmed.endsWith("|")) trimmed = trimmed.slice(0, -1);
  return trimmed.split("|").map((cell) => cell.trim());
}

function isSafeExternalUrl(rawHref: string): boolean {
  const trimmed = rawHref.trim().toLowerCase();
  return trimmed.startsWith("https://") || trimmed.startsWith("http://");
}

export function parseInlineTokens(input: string): InlineToken[] {
  const tokens: InlineToken[] = [];
  const pattern = /(`[^`]+`|\*\*[^*]+\*\*|\*[^*]+\*|\[[^\]]+\]\([^)]+\))/g;
  let cursor = 0;
  let match: RegExpExecArray | null = pattern.exec(input);

  while (match !== null) {
    if (match.index > cursor) {
      tokens.push({ type: "text", value: input.slice(cursor, match.index) });
    }
    const raw = match[0];
    if (raw.startsWith("`") && raw.endsWith("`")) {
      tokens.push({ type: "code", value: raw.slice(1, -1) });
    } else if (raw.startsWith("**") && raw.endsWith("**")) {
      tokens.push({ type: "strong", value: raw.slice(2, -2) });
    } else if (raw.startsWith("*") && raw.endsWith("*")) {
      tokens.push({ type: "em", value: raw.slice(1, -1) });
    } else if (raw.startsWith("[")) {
      const splitIdx = raw.indexOf("](");
      if (splitIdx > 1 && raw.endsWith(")")) {
        const label = raw.slice(1, splitIdx);
        const href = raw.slice(splitIdx + 2, -1);
        if (isSafeExternalUrl(href)) {
          tokens.push({ type: "link", label, href });
        } else {
          tokens.push({ type: "text", value: label });
        }
      } else {
        tokens.push({ type: "text", value: raw });
      }
    }
    cursor = match.index + raw.length;
    match = pattern.exec(input);
  }

  if (cursor < input.length) {
    tokens.push({ type: "text", value: input.slice(cursor) });
  }
  return tokens;
}

export function parseMarkdownDocument(rawMarkdown: string): ParsedMarkdownDocument {
  const lines = rawMarkdown.replace(/\r\n/g, "\n").split("\n");
  const blocks: MarkdownBlock[] = [];
  const sections: MarkdownSectionAnchor[] = [];
  const slugCounts = new Map<string, number>();

  let i = 0;
  while (i < lines.length) {
    const line = lines[i];
    const trimmed = line.trim();

    if (!trimmed) {
      i += 1;
      continue;
    }

    // Fenced code block
    if (trimmed.startsWith("```")) {
      const language = trimmed.slice(3).trim() || "text";
      const codeLines: string[] = [];
      i += 1;
      while (i < lines.length && !lines[i].trim().startsWith("```")) {
        codeLines.push(lines[i]);
        i += 1;
      }
      if (i < lines.length) i += 1;
      blocks.push({ type: "code-block", language, code: codeLines.join("\n") });
      continue;
    }

    // Horizontal rule
    if (/^(-{3,}|\*{3,})$/.test(trimmed)) {
      blocks.push({ type: "hr" });
      i += 1;
      continue;
    }

    // Heading (# .. ####)
    const headingMatch = /^(#{1,4})\s+(.+)$/.exec(trimmed);
    if (headingMatch) {
      const level = headingMatch[1].length as 1 | 2 | 3 | 4;
      const text = headingMatch[2].trim();
      const baseSlug = slugifyHeading(text, sections.length + 1);
      const seen = slugCounts.get(baseSlug) ?? 0;
      slugCounts.set(baseSlug, seen + 1);
      const id = seen === 0 ? baseSlug : `${baseSlug}-${seen + 1}`;
      blocks.push({ type: "heading", level, id, text });
      if (level === 2 || level === 3) {
        sections.push({ id, level, text: text.replace(/[`*]/g, "") });
      }
      i += 1;
      continue;
    }

    // Markdown table
    if (trimmed.includes("|") && i + 1 < lines.length && isTableSeparatorRow(lines[i + 1])) {
      const headers = splitTableRow(trimmed);
      const rows: string[][] = [];
      i += 2;
      while (i < lines.length) {
        const rowTrimmed = lines[i].trim();
        if (!rowTrimmed || !rowTrimmed.includes("|")) break;
        rows.push(splitTableRow(rowTrimmed));
        i += 1;
      }
      blocks.push({ type: "table", headers, rows });
      continue;
    }

    // Blockquote
    if (trimmed.startsWith(">")) {
      const quoteLines: string[] = [];
      while (i < lines.length && lines[i].trim().startsWith(">")) {
        quoteLines.push(lines[i].trim().replace(/^>\s?/, ""));
        i += 1;
      }
      blocks.push({ type: "blockquote", lines: quoteLines });
      continue;
    }

    // Unordered list
    if (/^[-*]\s+/.test(trimmed)) {
      const items: string[] = [];
      while (i < lines.length && /^[-*]\s+/.test(lines[i].trim())) {
        items.push(lines[i].trim().replace(/^[-*]\s+/, ""));
        i += 1;
      }
      blocks.push({ type: "unordered-list", items });
      continue;
    }

    // Ordered list
    if (/^\d+\.\s+/.test(trimmed)) {
      const items: string[] = [];
      while (i < lines.length && /^\d+\.\s+/.test(lines[i].trim())) {
        items.push(lines[i].trim().replace(/^\d+\.\s+/, ""));
        i += 1;
      }
      blocks.push({ type: "ordered-list", items });
      continue;
    }

    // Paragraph
    const paraLines: string[] = [];
    while (i < lines.length) {
      const cur = lines[i].trim();
      if (
        !cur ||
        cur.startsWith("```") ||
        cur.startsWith("#") ||
        cur.startsWith(">") ||
        /^(-{3,}|\*{3,})$/.test(cur) ||
        /^[-*]\s+/.test(cur) ||
        /^\d+\.\s+/.test(cur) ||
        (cur.includes("|") && i + 1 < lines.length && isTableSeparatorRow(lines[i + 1]))
      ) {
        break;
      }
      paraLines.push(cur);
      i += 1;
    }
    if (paraLines.length > 0) {
      blocks.push({ type: "paragraph", text: paraLines.join(" ") });
    } else {
      i += 1;
    }
  }

  return { blocks, sections };
}
