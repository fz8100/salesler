/* eslint-disable no-restricted-syntax */
'use client';
import Typography from '@/components/Typography';

export default function HeadingBlock({ content }: { content: string }) {
  if (!content) return null;
  return (
    <Typography variant="h3" className="mt-6 mb-3 text-slate-800">
      {content}
    </Typography>
  );
}
