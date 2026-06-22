'use client';

import { useState, useCallback, useRef } from 'react';
import { useTranslations } from 'next-intl';
import {
  Mic,
  ChevronUp,
  ChevronDown,
  Trash2,
  Loader2,
  CheckCircle,
  AlertTriangle,
  Lightbulb,
  ArrowRight,
  FileText,
  Download,
} from 'lucide-react';
import { useListVoiceMemosQuery, useDeleteVoiceMemoMutation, dealsApi } from '@/store/api/dealsApi';
import { useAppDispatch, useAppSelector } from '@/store/hooks';
import { useRealtime, type RealtimeMessage } from '@/hooks/useRealtime';

import Typography from '@/components/Typography';
import Card, { CardHeader, CardTitle, CardContent } from '@/components/Card';
import Badge from '@/components/Badge';
import EmptyState from '@/components/EmptyState';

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

const SENTIMENT_VARIANT: Record<string, 'success' | 'default' | 'warning'> = {
  positive: 'success',
  neutral: 'default',
  concerning: 'warning',
};

export default function VoiceMemoList({ dealId, workspaceId }: VoiceMemoListProps) {
  const t = useTranslations('voice');
  const dispatch = useAppDispatch();

  const { data, isLoading } = useListVoiceMemosQuery({ dealId, limit: 20 });
  const [deleteVoiceMemo] = useDeleteVoiceMemoMutation();
  const [expandedId, setExpandedId] = useState<string | null>(null);
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);
  const [playbackSpeeds, setPlaybackSpeeds] = useState<Record<string, number>>({});
  const audioRefs = useRef<Record<string, HTMLAudioElement | null>>({});

  const SPEED_OPTIONS = [1, 1.5, 2] as const;

  const handleSpeedChange = (memoId: string, speed: number) => {
    setPlaybackSpeeds((prev) => ({ ...prev, [memoId]: speed }));
    const audio = audioRefs.current[memoId];
    if (audio) {
      audio.playbackRate = speed;
    }
  };

  // Local state for processing memos that arrived via realtime before the server confirms
  const [processingMemos, setProcessingMemos] = useState<VoiceMemo[]>([]);

  // Merge server memos with any local processing placeholders
  const serverMemos = (data?.memos ?? []) as unknown as VoiceMemo[];
  const memos = [
    ...processingMemos.filter((pm) => !serverMemos.some((sm) => sm.memoId === pm.memoId)),
    ...serverMemos,
  ];

  // Listen for real-time updates
  const user = useAppSelector((s) => s.auth.user);
  useRealtime(
    [`workspace:${workspaceId}`, `user:${user?.id ?? ''}`],
    useCallback((msg: RealtimeMessage) => {
      if (msg.type === 'voice.memo.progress') {
        // Memo is being transcribed/processed -- add to local list if not present
        const memoId = msg.memoId as string;
        setProcessingMemos((prev) => {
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
        // Invalidate to fetch fresh data from server; clear processing placeholder
        dispatch(dealsApi.util.invalidateTags([{ type: 'VoiceMemos', id: dealId }]));
        setProcessingMemos((prev) => prev.filter((m) => m.memoId !== (msg.memoId as string)));
      } else if (msg.type === 'voice.memo.failed') {
        setProcessingMemos((prev) =>
          prev.map((m) =>
            m.memoId === msg.memoId ? { ...m, status: 'failed' as const } : m,
          ),
        );
      }
    }, [dispatch, dealId]),
  );

  const handleDeleteClick = (memoId: string) => {
    setConfirmDeleteId(memoId);
  };

  const handleDeleteConfirm = async () => {
    if (!confirmDeleteId) return;
    const memoId = confirmDeleteId;
    setConfirmDeleteId(null);
    try {
      await deleteVoiceMemo({ memoId, dealId }).unwrap();
      // Remove from local processing list too if present
      setProcessingMemos((prev) => prev.filter((m) => m.memoId !== memoId));
    } catch {
      // silently handle
    }
  };

  const handleRecordingComplete = () => {
    dispatch(dealsApi.util.invalidateTags([{ type: 'VoiceMemos', id: dealId }]));
  };

  const formatDuration = (seconds: number) => {
    const m = Math.floor(seconds / 60);
    const s = seconds % 60;
    return `${m}:${String(s).padStart(2, '0')}`;
  };

  return (
    <Card padding="none" className="mt-4 rounded-[24px]">
      <CardHeader>
        <div className="flex items-center justify-between">
          <CardTitle className="flex items-center gap-2 text-base">
            <Mic className="h-4 w-4 text-violet-500" />
            {t('title')}
          </CardTitle>
          <VoiceRecorder dealId={dealId} onRecordingComplete={handleRecordingComplete} />
        </div>
      </CardHeader>
      <CardContent>
        {isLoading && (
          <div className="space-y-3">
            {Array.from({ length: 2 }).map((_, i) => (
              <div key={i} className="h-16 animate-shimmer rounded-xl bg-neutral-100" />
            ))}
          </div>
        )}

        {!isLoading && memos.length === 0 && (
          <EmptyState
            icon={<Mic className="h-6 w-6" />}
            title={t('empty')}
            className="py-8"
          />
        )}

        {!isLoading && memos.length > 0 && (
          <div className="space-y-2">
            {memos.map((memo) => (
              <div
                key={memo.memoId}
                className="rounded-[24px] border-2 border-neutral-200 p-3 transition-all duration-200 hover:border-neutral-300 hover:bg-neutral-50"
              >
                {/* Header */}
                <div className="flex items-start justify-between">
                  <div className="flex-1">
                    <div className="flex items-center gap-2">
                      {memo.status === 'processing' && (
                        <Loader2 className="h-4 w-4 animate-spin text-primary-500" />
                      )}
                      <Typography variant="bodySm" className="font-medium text-neutral-800">
                        {memo.title}
                      </Typography>
                    </div>
                    <div className="mt-1 flex items-center gap-2">
                      <Typography variant="bodyXs" className="text-neutral-400">
                        {formatDuration(memo.audioDurationSeconds)}
                      </Typography>
                      <Typography variant="bodyXs" className="text-neutral-400">
                        {new Date(memo.createdAt).toLocaleDateString()}
                      </Typography>
                      {memo.status === 'processing' && (
                        <Badge variant="primary" size="sm">
                          {t('processing')}
                        </Badge>
                      )}
                      {memo.status === 'failed' && (
                        <Badge variant="danger" size="sm">
                          {t('failed')}
                        </Badge>
                      )}
                      {memo.insights && (
                        <Badge variant={SENTIMENT_VARIANT[memo.insights.sentiment] ?? 'default'} size="sm">
                          {t(`sentiment.${memo.insights.sentiment}`)}
                        </Badge>
                      )}
                    </div>
                  </div>
                  <div className="flex gap-1">
                    {memo.status === 'complete' && (
                      <button
                        onClick={() => setExpandedId(expandedId === memo.memoId ? null : memo.memoId)}
                        className="rounded-xl border-2 border-transparent p-1 text-neutral-400 transition-all duration-200 hover:border-neutral-200 hover:bg-neutral-100 hover:text-neutral-600"
                      >
                        {expandedId === memo.memoId ? (
                          <ChevronUp className="h-4 w-4" />
                        ) : (
                          <ChevronDown className="h-4 w-4" />
                        )}
                      </button>
                    )}
                    <button
                      onClick={() => handleDeleteClick(memo.memoId)}
                      className="rounded-xl border-2 border-transparent p-1 text-neutral-400 transition-all duration-200 hover:border-red-200 hover:bg-red-50 hover:text-red-500"
                    >
                      <Trash2 className="h-4 w-4" />
                    </button>
                  </div>
                </div>

                {/* L-13: Inline delete confirmation */}
                {confirmDeleteId === memo.memoId && (
                  <div className="mt-2 flex items-center gap-3 rounded-xl border-2 border-red-200 bg-red-50 p-2">
                    <Typography variant="bodyXs" className="text-red-700">
                      {t('confirmDelete')}
                    </Typography>
                    <div className="ml-auto flex gap-1.5">
                      <button
                        onClick={() => setConfirmDeleteId(null)}
                        className="rounded-xl px-2 py-1 text-xs font-medium text-neutral-600 transition-all duration-200 hover:bg-neutral-100"
                      >
                        {t('confirmNo')}
                      </button>
                      <button
                        onClick={handleDeleteConfirm}
                        className="rounded-xl bg-red-600 px-2 py-1 text-xs font-medium text-white transition-all duration-200 hover:bg-red-700"
                      >
                        {t('confirmYes')}
                      </button>
                    </div>
                  </div>
                )}

                {/* Expanded content */}
                {expandedId === memo.memoId && memo.status === 'complete' && (
                  <div className="mt-3 space-y-3 border-t border-neutral-100 pt-3">
                    {/* Transcript */}
                    {memo.transcript && (
                      <div>
                        <Typography variant="bodyXs" className="mb-1 flex items-center gap-1 font-medium text-neutral-500">
                          <FileText className="h-3 w-3" />
                          {t('transcript')}
                        </Typography>
                        <Typography variant="bodySm" className="whitespace-pre-wrap text-neutral-600">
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
                            <Typography variant="bodyXs" className="mb-1 flex items-center gap-1 font-medium text-neutral-500">
                              <CheckCircle className="h-3 w-3" />
                              {t('actionItems')}
                            </Typography>
                            <ul className="space-y-1">
                              {memo.insights.actionItems.map((item, i) => (
                                <li key={i} className="flex items-start gap-2 rounded-xl p-1.5 transition-all duration-200 hover:bg-neutral-50">
                                  <CheckCircle className="mt-0.5 h-4 w-4 flex-shrink-0 text-primary-500" />
                                  <Typography variant="bodySm" className="text-neutral-700">
                                    {item.text}
                                    {item.dueHint && (
                                      <span className="ml-1 text-neutral-400">({item.dueHint})</span>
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
                            <Typography variant="bodyXs" className="mb-1 flex items-center gap-1 font-medium text-neutral-500">
                              <ArrowRight className="h-3 w-3" />
                              {t('nextStep')}
                            </Typography>
                            <Typography variant="bodySm" className="text-neutral-700">
                              {memo.insights.suggestedNextStep}
                            </Typography>
                          </div>
                        )}

                        {/* Deal Updates */}
                        {memo.insights.dealUpdates.notes && (
                          <div>
                            <Typography variant="bodyXs" className="mb-1 flex items-center gap-1 font-medium text-neutral-500">
                              <Lightbulb className="h-3 w-3" />
                              {t('dealNotes')}
                            </Typography>
                            <Typography variant="bodySm" className="text-neutral-600">
                              {memo.insights.dealUpdates.notes}
                            </Typography>
                          </div>
                        )}

                        {memo.insights.dealUpdates.blockers && (
                          <div className="rounded-xl bg-amber-50 p-3">
                            <div className="flex items-start gap-2">
                              <AlertTriangle className="mt-0.5 h-4 w-4 flex-shrink-0 text-amber-600" />
                              <Typography variant="bodyXs" className="font-medium text-amber-700">
                                {t('blockers')}: {memo.insights.dealUpdates.blockers}
                              </Typography>
                            </div>
                          </div>
                        )}
                      </>
                    )}

                    {/* Audio playback — M-10: use stored content type instead of hardcoded audio/webm */}
                    {memo.audioUrl && (
                      <div className="space-y-2">
                        <audio
                          ref={(el) => { audioRefs.current[memo.memoId] = el; }}
                          controls
                          className="w-full"
                          preload="none"
                        >
                          <source src={memo.audioUrl} type={(memo as unknown as { contentType?: string }).contentType || 'audio/webm'} />
                        </audio>
                        <div className="flex items-center gap-3">
                          {/* Playback speed selector */}
                          <div className="flex items-center gap-1">
                            <Typography variant="bodyXs" className="text-neutral-500">
                              {t('speed')}:
                            </Typography>
                            {SPEED_OPTIONS.map((speed) => (
                              <button
                                key={speed}
                                onClick={() => handleSpeedChange(memo.memoId, speed)}
                                className={`rounded-md px-2 py-0.5 text-xs font-medium transition-all duration-200 ${
                                  (playbackSpeeds[memo.memoId] ?? 1) === speed
                                    ? 'bg-primary-100 text-primary-700 border-2 border-primary-300'
                                    : 'bg-neutral-100 text-neutral-600 border-2 border-transparent hover:border-neutral-200 hover:bg-neutral-200'
                                }`}
                              >
                                {speed}x
                              </button>
                            ))}
                          </div>
                          {/* Download button */}
                          <a
                            href={memo.audioUrl}
                            download
                            className="ml-auto flex items-center gap-1 rounded-xl border-2 border-transparent px-2 py-1 text-xs font-medium text-neutral-500 transition-all duration-200 hover:border-neutral-200 hover:bg-neutral-100 hover:text-neutral-700"
                          >
                            <Download className="h-3.5 w-3.5" />
                            {t('download')}
                          </a>
                        </div>
                      </div>
                    )}
                  </div>
                )}
              </div>
            ))}
          </div>
        )}
      </CardContent>
    </Card>
  );
}
