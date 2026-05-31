'use client';

import { useState, useEffect, useCallback } from 'react';
import { useTranslations } from 'next-intl';
import { apiClient } from '@/lib/apiClient';
import { useRealtime, type RealtimeMessage } from '@/hooks/useRealtime';
import { getUser } from '@/lib/authClient';
import Typography from '@/components/Typography';
import Card from '@/components/Card';
import Button from '@/components/Button';
import VoiceRecorder from './VoiceRecorder';

interface VoiceInsights {
  actionItems: { text: string; dueHint?: string | null }[];
  dealUpdates: {
    stage: string | null;
    value: number | null;
    blockers: string | null;
    notes: string | null;
  };
  sentiment: 'positive' | 'neutral' | 'concerning';
  suggestedNextStep: string;
}

interface VoiceMemo {
  memoId: string;
  title: string;
  transcript: string;
  audioDurationSeconds: number;
  status: 'processing' | 'complete' | 'failed';
  insights?: VoiceInsights;
  audioUrl?: string;
  createdAt: string;
}

interface VoiceMemoListProps {
  dealId: string;
  workspaceId: string;
}

const SENTIMENT_COLORS: Record<string, string> = {
  positive: 'bg-green-100 text-green-700',
  neutral: 'bg-slate-100 text-slate-600',
  concerning: 'bg-amber-100 text-amber-700',
};

export default function VoiceMemoList({ dealId, workspaceId }: VoiceMemoListProps) {
  const t = useTranslations('voice');

  const [memos, setMemos] = useState<VoiceMemo[]>([]);
  const [loading, setLoading] = useState(true);
  const [expandedId, setExpandedId] = useState<string | null>(null);

  const loadMemos = useCallback(async () => {
    try {
      const res = await apiClient.get<{ memos: VoiceMemo[] }>(
        `/voice?dealId=${dealId}&limit=20`,
      );
      setMemos(res.memos);
    } catch {
      // silently handle
    } finally {
      setLoading(false);
    }
  }, [dealId]);

  useEffect(() => {
    loadMemos();
  }, [loadMemos]);

  // Listen for real-time updates
  const user = getUser();
  useRealtime(
    [`workspace:${workspaceId}`, `user:${user?.id ?? ''}`],
    useCallback((msg: RealtimeMessage) => {
      if (msg.type === 'voice.memo.progress') {
        // Memo is being transcribed/processed — add to list if not present
        const memoId = msg.memoId as string;
        setMemos((prev) => {
          if (prev.some((m) => m.memoId === memoId)) return prev;
          return [
            {
              memoId,
              title: 'Processing...',
              transcript: '',
              audioDurationSeconds: 0,
              status: 'processing' as const,
              createdAt: new Date().toISOString(),
            },
            ...prev,
          ];
        });
      } else if (msg.type === 'voice.memo.complete') {
        loadMemos();
      } else if (msg.type === 'voice.memo.failed') {
        setMemos((prev) =>
          prev.map((m) =>
            m.memoId === msg.memoId ? { ...m, status: 'failed' as const } : m,
          ),
        );
      }
    }, [loadMemos]),
  );

  const handleDelete = async (memoId: string) => {
    if (!window.confirm(t('confirmDelete'))) return;
    try {
      await apiClient.delete(`/voice/${memoId}`);
      setMemos((prev) => prev.filter((m) => m.memoId !== memoId));
    } catch {
      // silently handle
    }
  };

  const formatDuration = (seconds: number) => {
    const m = Math.floor(seconds / 60);
    const s = seconds % 60;
    return `${m}:${String(s).padStart(2, '0')}`;
  };

  return (
    <Card className="mt-4 p-6">
      <div className="mb-4 flex items-center justify-between">
        <div className="flex items-center gap-2">
          <svg className="h-5 w-5 text-violet-500" fill="none" viewBox="0 0 24 24" strokeWidth={1.5} stroke="currentColor">
            <path strokeLinecap="round" strokeLinejoin="round" d="M12 18.75a6 6 0 0 0 6-6v-1.5m-6 7.5a6 6 0 0 1-6-6v-1.5m6 7.5v3.75m-3.75 0h7.5M12 15.75a3 3 0 0 1-3-3V4.5a3 3 0 1 1 6 0v8.25a3 3 0 0 1-3 3Z" />
          </svg>
          <Typography variant="h4">{t('title')}</Typography>
        </div>
        <VoiceRecorder dealId={dealId} onRecordingComplete={loadMemos} />
      </div>

      {loading && (
        <div className="space-y-3">
          {Array.from({ length: 2 }).map((_, i) => (
            <div key={i} className="h-16 animate-pulse rounded-lg bg-slate-100" />
          ))}
        </div>
      )}

      {!loading && memos.length === 0 && (
        <Typography variant="bodySm" className="text-slate-400">
          {t('empty')}
        </Typography>
      )}

      {!loading && memos.length > 0 && (
        <div className="space-y-3">
          {memos.map((memo) => (
            <div
              key={memo.memoId}
              className="rounded-lg border border-slate-200 p-3"
            >
              {/* Header */}
              <div className="flex items-start justify-between">
                <div className="flex-1">
                  <div className="flex items-center gap-2">
                    {memo.status === 'processing' && (
                      <svg className="h-4 w-4 animate-spin text-accent-500" viewBox="0 0 24 24" fill="none">
                        <circle cx="12" cy="12" r="10" stroke="currentColor" strokeOpacity="0.25" strokeWidth="3" />
                        <path d="M12 2a10 10 0 0 1 10 10" stroke="currentColor" strokeWidth="3" strokeLinecap="round" />
                      </svg>
                    )}
                    <Typography variant="bodySm" className="font-medium text-slate-800">
                      {memo.title}
                    </Typography>
                  </div>
                  <div className="mt-1 flex items-center gap-2">
                    <Typography variant="bodyXs" className="text-slate-400">
                      {formatDuration(memo.audioDurationSeconds)}
                    </Typography>
                    <Typography variant="bodyXs" className="text-slate-400">
                      {new Date(memo.createdAt).toLocaleDateString()}
                    </Typography>
                    {memo.status === 'processing' && (
                      <Typography variant="bodyXs" className="text-accent-500">
                        {t('processing')}
                      </Typography>
                    )}
                    {memo.status === 'failed' && (
                      <Typography variant="bodyXs" className="text-red-500">
                        {t('failed')}
                      </Typography>
                    )}
                    {memo.insights && (
                      <span className={`rounded-full px-2 py-0.5 text-xs font-medium ${SENTIMENT_COLORS[memo.insights.sentiment]}`}>
                        {t(`sentiment.${memo.insights.sentiment}`)}
                      </span>
                    )}
                  </div>
                </div>
                <div className="flex gap-1">
                  {memo.status === 'complete' && (
                    <button
                      onClick={() => setExpandedId(expandedId === memo.memoId ? null : memo.memoId)}
                      className="rounded p-1 text-slate-400 hover:bg-slate-100 hover:text-slate-600"
                    >
                      <svg className="h-4 w-4" fill="none" viewBox="0 0 24 24" strokeWidth={1.5} stroke="currentColor">
                        {expandedId === memo.memoId ? (
                          <path strokeLinecap="round" strokeLinejoin="round" d="m4.5 15.75 7.5-7.5 7.5 7.5" />
                        ) : (
                          <path strokeLinecap="round" strokeLinejoin="round" d="m19.5 8.25-7.5 7.5-7.5-7.5" />
                        )}
                      </svg>
                    </button>
                  )}
                  <button
                    onClick={() => handleDelete(memo.memoId)}
                    className="rounded p-1 text-slate-400 hover:bg-red-50 hover:text-red-500"
                  >
                    <svg className="h-4 w-4" fill="none" viewBox="0 0 24 24" strokeWidth={1.5} stroke="currentColor">
                      <path strokeLinecap="round" strokeLinejoin="round" d="m14.74 9-.346 9m-4.788 0L9.26 9m9.968-3.21c.342.052.682.107 1.022.166m-1.022-.165L18.16 19.673a2.25 2.25 0 0 1-2.244 2.077H8.084a2.25 2.25 0 0 1-2.244-2.077L4.772 5.79m14.456 0a48.108 48.108 0 0 0-3.478-.397m-12 .562c.34-.059.68-.114 1.022-.165m0 0a48.11 48.11 0 0 1 3.478-.397m7.5 0v-.916c0-1.18-.91-2.164-2.09-2.201a51.964 51.964 0 0 0-3.32 0c-1.18.037-2.09 1.022-2.09 2.201v.916m7.5 0a48.667 48.667 0 0 0-7.5 0" />
                    </svg>
                  </button>
                </div>
              </div>

              {/* Expanded content */}
              {expandedId === memo.memoId && memo.status === 'complete' && (
                <div className="mt-3 space-y-3 border-t border-slate-100 pt-3">
                  {/* Transcript */}
                  {memo.transcript && (
                    <div>
                      <Typography variant="bodyXs" className="mb-1 font-medium text-slate-500">
                        {t('transcript')}
                      </Typography>
                      <Typography variant="bodySm" className="whitespace-pre-wrap text-slate-600">
                        {memo.transcript}
                      </Typography>
                    </div>
                  )}

                  {/* Insights */}
                  {memo.insights && (
                    <>
                      {/* Action Items */}
                      {memo.insights.actionItems.length > 0 && (
                        <div>
                          <Typography variant="bodyXs" className="mb-1 font-medium text-slate-500">
                            {t('actionItems')}
                          </Typography>
                          <ul className="space-y-1">
                            {memo.insights.actionItems.map((item, i) => (
                              <li key={i} className="flex items-start gap-2">
                                <svg className="mt-0.5 h-4 w-4 flex-shrink-0 text-accent-500" fill="none" viewBox="0 0 24 24" strokeWidth={2} stroke="currentColor">
                                  <path strokeLinecap="round" strokeLinejoin="round" d="m4.5 12.75 6 6 9-13.5" />
                                </svg>
                                <Typography variant="bodySm" className="text-slate-700">
                                  {item.text}
                                  {item.dueHint && (
                                    <span className="ml-1 text-slate-400">({item.dueHint})</span>
                                  )}
                                </Typography>
                              </li>
                            ))}
                          </ul>
                        </div>
                      )}

                      {/* Suggested Next Step */}
                      {memo.insights.suggestedNextStep && (
                        <div>
                          <Typography variant="bodyXs" className="mb-1 font-medium text-slate-500">
                            {t('nextStep')}
                          </Typography>
                          <Typography variant="bodySm" className="text-slate-700">
                            {memo.insights.suggestedNextStep}
                          </Typography>
                        </div>
                      )}

                      {/* Deal Updates */}
                      {memo.insights.dealUpdates.notes && (
                        <div>
                          <Typography variant="bodyXs" className="mb-1 font-medium text-slate-500">
                            {t('dealNotes')}
                          </Typography>
                          <Typography variant="bodySm" className="text-slate-600">
                            {memo.insights.dealUpdates.notes}
                          </Typography>
                        </div>
                      )}

                      {memo.insights.dealUpdates.blockers && (
                        <div className="rounded bg-amber-50 p-2">
                          <Typography variant="bodyXs" className="font-medium text-amber-700">
                            {t('blockers')}: {memo.insights.dealUpdates.blockers}
                          </Typography>
                        </div>
                      )}
                    </>
                  )}

                  {/* Audio playback */}
                  {memo.audioUrl && (
                    <audio controls className="w-full" preload="none">
                      <source src={memo.audioUrl} type="audio/webm" />
                    </audio>
                  )}
                </div>
              )}
            </div>
          ))}
        </div>
      )}
    </Card>
  );
}
