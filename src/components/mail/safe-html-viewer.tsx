"use client";

import * as React from "react";
import DOMPurify from "isomorphic-dompurify";

interface SafeHtmlViewerProps {
  htmlBody: string | null;
  textBody: string | null;
}

export function SafeHtmlViewer({ htmlBody, textBody }: SafeHtmlViewerProps) {
  const sanitizedHtml = React.useMemo(() => {
    if (!htmlBody) return null;
    const clean = DOMPurify.sanitize(htmlBody, {
      USE_PROFILES: { html: true },
      FORBID_TAGS: ["script", "iframe", "object", "embed", "form", "input", "style"],
      FORBID_ATTR: ["onerror", "onload", "onclick", "onmouseover"],
      ADD_ATTR: ["target", "rel"],
    });
    return clean.replace(
      /<a\s+/gi,
      '<a target="_blank" rel="noopener noreferrer" '
    );
  }, [htmlBody]);

  if (sanitizedHtml) {
    return (
      <div
        className="mail-html-body overflow-x-auto"
        dangerouslySetInnerHTML={{ __html: sanitizedHtml }}
      />
    );
  }

  return (
    <div className="whitespace-pre-wrap break-words font-sans text-[14.5px] leading-relaxed text-[#DCDCE0]">
      {textBody?.trim() || "(Empty message)"}
    </div>
  );
}
