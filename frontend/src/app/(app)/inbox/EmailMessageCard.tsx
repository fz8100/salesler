'use client';

import DOMPurify from 'dompurify';
import { Paperclip, Download } from 'lucide-react';
import { useLazyGetAttachmentUrlQuery } from '@/store/api/inboxApi';
import Typography from '@/components/Typography';
import { cn } from '@/lib/cn';

interface ThreadEmail {
  emailId: string;
  threadId: string;
  from: string;
  fromName?: string;
  to: string[];
  cc?: string[];
  subject: string;
  bodyText?: string;
  bodyHtml?: string;
  snippet: string;
  direction: 'inbound' | 'outbound';
  isRead: boolean;
  dealId?: string;
  messageId: string;
  integrationEmail: string;
  receivedAt: string;
  attachments?: {
    attachmentId: string;
    filename: string;
    contentType: string;
    size: number;
    s3Key: string;
  }[];
}

function AttachmentPill({ emailId, attachment }: { emailId: string; attachment: { attachmentId: string; filename: string; size: number } }) {
  const [getAttachmentUrl] = useLazyGetAttachmentUrlQuery();

  const handleDownload = async (e: React.MouseEvent) => {
    e.preventDefault();
    try {
      const res = await getAttachmentUrl({ emailId, attachmentId: attachment.attachmentId }).unwrap();
      if (res?.url) {
        window.open(res.url, '_blank', 'noopener,noreferrer');
      }
    } catch {
      console.warn('Failed to load attachment URL');
    }
  };

  const kb = Math.round(attachment.size / 1024);
  return (
    <button
      onClick={handleDownload}
      className="flex items-center gap-2 rounded-full border border-neutral-200 bg-white px-3 py-2 text-sm text-neutral-700 shadow-sm transition-colors hover:bg-neutral-50 cursor-pointer"
    >
      <Paperclip className="h-4 w-4 text-neutral-400" />
      <span className="max-w-[200px] truncate font-medium">{attachment.filename}</span>
      <span className="text-xs text-neutral-400">({kb} KB)</span>
      <Download className="ml-1 h-3.5 w-3.5 text-neutral-400" />
    </button>
  );
}

function sanitizeHtml(html: string): string {
  return DOMPurify.sanitize(html, {
    ALLOWED_TAGS: [
      'a', 'b', 'i', 'u', 'em', 'strong', 'p', 'br', 'div', 'span',
      'ul', 'ol', 'li', 'h1', 'h2', 'h3', 'h4', 'h5', 'h6',
      'blockquote', 'pre', 'code', 'table', 'thead', 'tbody', 'tr', 'td', 'th',
      'img', 'hr', 'sup', 'sub', 'small',
    ],
    ALLOWED_ATTR: ['href', 'src', 'alt', 'title', 'class', 'target', 'width', 'height'],
    // M-19: Forbid 'style' attribute to prevent CSS-based attacks (e.g. data exfiltration)
    FORBID_ATTR: ['style'],
    ALLOW_DATA_ATTR: false,
    ADD_ATTR: ['target'],
  });
}

function formatDateTime(dateStr: string): string {
  const date = new Date(dateStr);
  const now = new Date();
  const diffMs = now.getTime() - date.getTime();
  const diffDay = Math.floor(diffMs / 86400000);

  const timeStr = date.toLocaleTimeString(undefined, { hour: '2-digit', minute: '2-digit' });

  if (diffDay === 0) return `Today at ${timeStr}`;
  if (diffDay === 1) return `Yesterday at ${timeStr}`;
  if (diffDay < 7) {
    return `${date.toLocaleDateString(undefined, { weekday: 'long' })} at ${timeStr}`;
  }
  return `${date.toLocaleDateString()} ${timeStr}`;
}

interface EmailMessageCardProps {
  msg: ThreadEmail;
  idx: number;
  t: (key: string) => string;
}

export default function EmailMessageCard({ msg, idx, t }: EmailMessageCardProps) {
  const isOutbound = msg.direction === 'outbound';
  const initial = (msg.fromName?.[0] || msg.from[0] || '?').toUpperCase();
  const isFirst = idx === 0;

  return (
    <div
      className={cn('mb-6 animate-fade-in-up', isOutbound && 'pl-8')}
      style={{ animationDelay: `${idx * 60}ms` }}
    >
      {/* Thread separator */}
      {!isFirst && (
        <div className="mb-4 flex items-center gap-3">
          <div className="h-px flex-1 bg-neutral-100" />
          <Typography variant="caption" className="text-[10px] font-medium text-neutral-300 tracking-wide">reply</Typography>
          <div className="h-px flex-1 bg-neutral-100" />
        </div>
      )}
      <div className="flex items-center gap-2">
        <div
          className={cn(
            'flex h-8 w-8 flex-shrink-0 items-center justify-center rounded-full text-xs font-medium transition-all duration-200',
            isOutbound
              ? 'bg-gradient-to-br from-primary-400 to-primary-600 text-white shadow-sm'
              : 'bg-neutral-100 text-neutral-600',
          )}
        >
          {initial}
        </div>
        <div className="min-w-0 flex-1">
          <Typography variant="bodySm" as="span" className="font-medium text-neutral-900">
            {isOutbound ? t('you') : (msg.fromName || msg.from)}
          </Typography>
          <Typography variant="bodyXs" as="span" className="ml-2 text-neutral-400">
            {formatDateTime(msg.receivedAt)}
          </Typography>
        </div>
      </div>
      <div className="ml-10 mt-2">
        {msg.bodyHtml ? (
          <div
            className="prose prose-sm max-w-none text-neutral-700 [&_a]:text-primary-600 [&_img]:max-w-full"
            dangerouslySetInnerHTML={{ __html: sanitizeHtml(msg.bodyHtml) }}
          />
        ) : (
          <Typography variant="bodySm" as="div" className="whitespace-pre-wrap text-neutral-700">
            {msg.bodyText || msg.snippet}
          </Typography>
        )}
      </div>
      {msg.attachments && msg.attachments.length > 0 && (
        <div className="ml-10 mt-3 flex flex-wrap gap-2">
          {msg.attachments.map((att) => (
            <AttachmentPill key={att.attachmentId} emailId={msg.emailId} attachment={att} />
          ))}
        </div>
      )}
    </div>
  );
}
