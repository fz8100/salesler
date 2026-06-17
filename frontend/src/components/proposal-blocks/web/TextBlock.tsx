/* eslint-disable no-restricted-syntax */
'use client';
import DOMPurify from 'dompurify';

function renderMarkdown(text: string): string {
  const html = text
    .replace(/\*\*(.*?)\*\*/g, '<strong>$1</strong>')
    .replace(/\*(.*?)\*/g, '<em>$1</em>')
    .replace(/\n\n/g, '</p><p class="mb-4 last:mb-0">')
    .replace(/\n/g, '<br />');
  return DOMPurify.sanitize(`<p class="mb-4 last:mb-0">${html}</p>`);
}

export default function TextBlock({ content }: { content: string }) {
  if (!content) return null;
  return (
    <div
      className="prose prose-slate max-w-none text-slate-700 text-base leading-relaxed"
      dangerouslySetInnerHTML={{ __html: renderMarkdown(content) }}
    />
  );
}
