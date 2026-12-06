import { useEffect, useMemo, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { BookOpen, Check, Copy, FileText, List, X } from "lucide-react";
import {
  parseInlineTokens,
  parseMarkdownDocument,
  PROJECT_DOCS,
  type MarkdownBlock
} from "../docs/projectDocsData";
import type { Locale } from "../engine/types";
import type { TranslationPack } from "../i18n/translations";

export interface ProjectDocsDrawerProps {
  open: boolean;
  onClose: () => void;
  locale: Locale;
  t: TranslationPack;
}

function renderInline(text: string, keyPrefix: string) {
  const tokens = parseInlineTokens(text);
  return tokens.map((tok, idx) => {
    const key = `${keyPrefix}-${idx}`;
    if (tok.type === "code") {
      return (
        <code key={key} className="vm-doc-inline-code">
          {tok.value}
        </code>
      );
    }
    if (tok.type === "strong") {
      return <strong key={key}>{tok.value}</strong>;
    }
    if (tok.type === "em") {
      return <em key={key}>{tok.value}</em>;
    }
    if (tok.type === "link") {
      return (
        <a
          key={key}
          href={tok.href}
          target="_blank"
          rel="noopener noreferrer"
          className="vm-doc-link"
        >
          {tok.label}
        </a>
      );
    }
    return <span key={key}>{tok.value}</span>;
  });
}

function renderMarkdownBlock(block: MarkdownBlock, index: number) {
  const key = `md-block-${index}`;
  switch (block.type) {
    case "heading": {
      if (block.level === 1) {
        return (
          <h1 key={key} className="vm-doc-h1" data-doc-section={block.id}>
            {renderInline(block.text, key)}
          </h1>
        );
      }
      if (block.level === 2) {
        return (
          <h2 key={key} className="vm-doc-h2" data-doc-section={block.id}>
            {renderInline(block.text, key)}
          </h2>
        );
      }
      if (block.level === 3) {
        return (
          <h3 key={key} className="vm-doc-h3" data-doc-section={block.id}>
            {renderInline(block.text, key)}
          </h3>
        );
      }
      return (
        <h4 key={key} className="vm-doc-h4" data-doc-section={block.id}>
          {renderInline(block.text, key)}
        </h4>
      );
    }
    case "paragraph":
      return (
        <p key={key} className="vm-doc-p">
          {renderInline(block.text, key)}
        </p>
      );
    case "unordered-list":
      return (
        <ul key={key} className="vm-doc-ul">
          {block.items.map((item, itemIdx) => (
            <li key={`${key}-li-${itemIdx}`}>{renderInline(item, `${key}-li-${itemIdx}`)}</li>
          ))}
        </ul>
      );
    case "ordered-list":
      return (
        <ol key={key} className="vm-doc-ol">
          {block.items.map((item, itemIdx) => (
            <li key={`${key}-oli-${itemIdx}`}>{renderInline(item, `${key}-oli-${itemIdx}`)}</li>
          ))}
        </ol>
      );
    case "code-block":
      return (
        <div key={key} className="vm-doc-code-wrap">
          <div className="vm-doc-code-lang">{block.language}</div>
          <pre className="vm-doc-pre">
            <code>{block.code}</code>
          </pre>
        </div>
      );
    case "table":
      return (
        <div key={key} className="vm-doc-table-wrap">
          <table className="vm-doc-table">
            <thead>
              <tr>
                {block.headers.map((head, hIdx) => (
                  <th key={`${key}-th-${hIdx}`}>{renderInline(head, `${key}-th-${hIdx}`)}</th>
                ))}
              </tr>
            </thead>
            <tbody>
              {block.rows.map((row, rIdx) => (
                <tr key={`${key}-tr-${rIdx}`}>
                  {row.map((cell, cIdx) => (
                    <td key={`${key}-td-${rIdx}-${cIdx}`}>
                      {renderInline(cell, `${key}-td-${rIdx}-${cIdx}`)}
                    </td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      );
    case "blockquote":
      return (
        <blockquote key={key} className="vm-doc-quote">
          {block.lines.map((line, lIdx) => (
            <p key={`${key}-q-${lIdx}`}>{renderInline(line, `${key}-q-${lIdx}`)}</p>
          ))}
        </blockquote>
      );
    case "hr":
      return <hr key={key} className="vm-doc-hr" />;
  }
}

export default function ProjectDocsDrawer({
  open,
  onClose,
  locale,
  t
}: ProjectDocsDrawerProps) {
  const [activeTab, setActiveTab] = useState<number>(0);
  const [copied, setCopied] = useState<boolean>(false);
  const contentScrollRef = useRef<HTMLDivElement | null>(null);

  const activeDoc = PROJECT_DOCS[activeTab] ?? PROJECT_DOCS[0];
  const parsedDoc = useMemo(() => parseMarkdownDocument(activeDoc.content), [activeDoc.content]);

  // Pause background WebGL reactor while reader modal is open (0% GPU burn)
  useEffect(() => {
    if (!open || typeof window === "undefined") return;
    window.dispatchEvent(new CustomEvent("tvt:pause-bg-webgl", { detail: { paused: true } }));
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";

    const handleKeyDown = (ev: KeyboardEvent) => {
      if (ev.key === "Escape") {
        ev.preventDefault();
        onClose();
      }
    };
    window.addEventListener("keydown", handleKeyDown);

    return () => {
      window.removeEventListener("keydown", handleKeyDown);
      document.body.style.overflow = prevOverflow;
      window.dispatchEvent(new CustomEvent("tvt:pause-bg-webgl", { detail: { paused: false } }));
    };
  }, [open, onClose]);

  useEffect(() => {
    if (contentScrollRef.current) {
      contentScrollRef.current.scrollTop = 0;
    }
    setCopied(false);
  }, [activeTab]);

  if (!open || typeof document === "undefined") {
    return null;
  }

  const handleCopyMarkdown = async () => {
    try {
      await navigator.clipboard.writeText(activeDoc.content);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 1800);
    } catch {
      setCopied(false);
    }
  };

  const handleJumpSection = (sectionId: string) => {
    const container = contentScrollRef.current;
    if (!container) return;
    const target = container.querySelector(`[data-doc-section="${sectionId}"]`);
    if (target instanceof HTMLElement) {
      target.scrollIntoView({ behavior: "instant", block: "start" });
    }
  };

  const activeCopy = activeDoc.labels[locale];

  return createPortal(
    <div
      className="vm-docs-backdrop"
      role="presentation"
      onClick={(ev) => {
        if (ev.target === ev.currentTarget) {
          onClose();
        }
      }}
    >
      <div
        className="vm-docs-modal"
        role="dialog"
        aria-modal="true"
        aria-label={t.docsDrawerTitle}
        data-testid="project-docs-drawer"
      >
        <div className="vm-docs-top">
          <div className="vm-docs-title-block">
            <span className="vm-docs-kicker">
              <BookOpen size={13} /> {t.docsDrawerTitle}
            </span>
            <h2 className="vm-docs-heading">{activeCopy.title}</h2>
            <span className="vm-docs-sub">{activeCopy.subtitle}</span>
          </div>

          <div className="vm-docs-top-actions">
            <span className="vm-pill vm-pill-amethyst vm-docs-file-pill">
              <FileText size={11} /> {activeDoc.filename}
            </span>
            <button
              type="button"
              className="vm-header-btn"
              onClick={handleCopyMarkdown}
              data-testid="project-docs-copy"
            >
              {copied ? <Check size={12} /> : <Copy size={12} />}
              {copied ? t.docsCopiedMd : t.docsCopyMd}
            </button>
            <button
              type="button"
              className="vm-docs-close-btn"
              onClick={onClose}
              aria-label={t.docsCloseLabel}
              data-testid="project-docs-close"
            >
              <X size={14} /> ESC
            </button>
          </div>
        </div>

        <div className="vm-docs-tabs" role="tablist" aria-label={t.docsDrawerTitle}>
          {PROJECT_DOCS.map((doc) => {
            const isSelected = doc.tabIndex === activeTab;
            const label = doc.labels[locale].tab;
            return (
              <button
                key={doc.id}
                type="button"
                role="tab"
                aria-selected={isSelected}
                data-testid={`project-docs-tab-${doc.tabIndex}`}
                onClick={() => setActiveTab(doc.tabIndex)}
                className={`vm-docs-tab-btn ${isSelected ? "vm-docs-tab-btn-active" : ""}`}
              >
                {label}
              </button>
            );
          })}
        </div>

        <div className="vm-docs-body">
          <nav
            className="vm-docs-toc vm-scroll-contain"
            aria-label={t.docsQuickJump}
          >
            <div className="vm-docs-toc-head">
              <List size={12} /> {t.docsQuickJump}
            </div>
            <div className="vm-docs-toc-list">
              {parsedDoc.sections.map((sec) => (
                <button
                  key={sec.id}
                  type="button"
                  onClick={() => handleJumpSection(sec.id)}
                  className={`vm-docs-toc-btn ${sec.level === 3 ? "vm-docs-toc-btn-sub" : ""}`}
                >
                  {sec.text}
                </button>
              ))}
            </div>
          </nav>

          <article
            ref={contentScrollRef}
            className="vm-docs-content vm-scroll-contain"
            tabIndex={0}
          >
            {parsedDoc.blocks.map((block, idx) => renderMarkdownBlock(block, idx))}
          </article>
        </div>
      </div>
    </div>,
    document.body
  );
}
