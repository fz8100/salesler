/* eslint-disable no-restricted-syntax */
'use client';
import type { CalloutVariant } from '../types';
import Typography from '@/components/Typography';
import { BLOCK_COLORS } from '../blockStyles';
import { Info, CheckCircle, AlertTriangle, Sparkles } from 'lucide-react';

interface CalloutBlockProps {
  content: string;
  variant?: CalloutVariant;
}

const iconMap: Record<CalloutVariant, React.ReactNode> = {
  info: <Info className="h-5 w-5" />,
  success: <CheckCircle className="h-5 w-5" />,
  warning: <AlertTriangle className="h-5 w-5" />,
  highlight: <Sparkles className="h-5 w-5" />,
};

export default function CalloutBlock({ content, variant = 'info' }: CalloutBlockProps) {
  if (!content) return null;

  const colors = BLOCK_COLORS.callout[variant];

  return (
    <div
      className="flex gap-3 rounded-xl border-l-4 p-4"
      style={{
        backgroundColor: colors.bg,
        borderLeftColor: colors.border,
      }}
    >
      <div className="flex-shrink-0 pt-0.5" style={{ color: colors.border }}>
        {iconMap[variant]}
      </div>
      <div className="min-w-0 flex-1">
        <Typography variant="bodyMd" style={{ color: colors.text }}>
          {content}
        </Typography>
      </div>
    </div>
  );
}
