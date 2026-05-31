'use client';

import { useState, useRef, useCallback, useEffect } from 'react';
import { useTranslations } from 'next-intl';
import { apiClient } from '@/lib/apiClient';
import Button from '@/components/Button';
import Typography from '@/components/Typography';

interface VoiceRecorderProps {
  dealId: string;
  onRecordingComplete: () => void;
}

type RecordingState = 'idle' | 'recording' | 'uploading' | 'error' | 'tierLimit';

interface UsageInfo {
  minutesUsed: number;
  monthlyLimit: number;
}

export default function VoiceRecorder({ dealId, onRecordingComplete }: VoiceRecorderProps) {
  const t = useTranslations('voice.recorder');

  const [state, setState] = useState<RecordingState>('idle');
  const [elapsed, setElapsed] = useState(0);
  const [errorMsg, setErrorMsg] = useState('');
  const [usage, setUsage] = useState<UsageInfo | null>(null);

  const mediaRecorderRef = useRef<MediaRecorder | null>(null);
  const chunksRef = useRef<Blob[]>([]);
  const streamRef = useRef<MediaStream | null>(null);
  const timerRef = useRef<ReturnType<typeof setInterval> | null>(null);
  const startTimeRef = useRef<number>(0);

  // Fetch usage on mount
  useEffect(() => {
    apiClient
      .get<{ minutesUsed: number; monthlyLimit: number }>('/voice/usage')
      .then((data) => setUsage({ minutesUsed: data.minutesUsed, monthlyLimit: data.monthlyLimit }))
      .catch(() => { /* silently handle — non-critical */ });
  }, []);

  // Cleanup on unmount
  useEffect(() => {
    return () => {
      if (timerRef.current) clearInterval(timerRef.current);
      if (streamRef.current) {
        streamRef.current.getTracks().forEach((track) => track.stop());
      }
    };
  }, []);

  const startRecording = useCallback(async () => {
    setErrorMsg('');
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      streamRef.current = stream;

      const mediaRecorder = new MediaRecorder(stream, {
        mimeType: MediaRecorder.isTypeSupported('audio/webm;codecs=opus')
          ? 'audio/webm;codecs=opus'
          : 'audio/webm',
      });
      mediaRecorderRef.current = mediaRecorder;
      chunksRef.current = [];

      mediaRecorder.ondataavailable = (e) => {
        if (e.data.size > 0) chunksRef.current.push(e.data);
      };

      mediaRecorder.start(1000); // Collect data every second
      startTimeRef.current = Date.now();
      setState('recording');

      timerRef.current = setInterval(() => {
        setElapsed(Math.floor((Date.now() - startTimeRef.current) / 1000));
      }, 1000);
    } catch {
      setErrorMsg(t('micPermissionDenied'));
      setState('error');
    }
  }, [t]);

  const stopAndUpload = useCallback(async () => {
    if (!mediaRecorderRef.current) return;

    // Stop timer
    if (timerRef.current) {
      clearInterval(timerRef.current);
      timerRef.current = null;
    }

    const durationSeconds = Math.floor((Date.now() - startTimeRef.current) / 1000);

    // Stop recording
    const recorder = mediaRecorderRef.current;
    const stopped = new Promise<void>((resolve) => {
      recorder.onstop = () => resolve();
    });
    recorder.stop();
    await stopped;

    // Stop microphone
    if (streamRef.current) {
      streamRef.current.getTracks().forEach((track) => track.stop());
      streamRef.current = null;
    }

    if (durationSeconds < 1) {
      setState('idle');
      setElapsed(0);
      return;
    }

    setState('uploading');

    try {
      // 1. Request upload URL from backend
      const { memoId, uploadUrl, audioS3Key } = await apiClient.post<{
        memoId: string;
        uploadUrl: string;
        audioS3Key: string;
      }>('/voice/start', { dealId });

      // 2. Upload audio to S3
      const blob = new Blob(chunksRef.current, { type: 'audio/webm' });

      await fetch(uploadUrl, {
        method: 'PUT',
        headers: { 'Content-Type': 'audio/webm' },
        body: blob,
      });

      // 3. Finalize — triggers async processing
      await apiClient.post(`/voice/${memoId}/finalize`, {
        audioS3Key,
        durationSeconds,
        dealId,
      });

      setState('idle');
      setElapsed(0);
      onRecordingComplete();
    } catch (err: unknown) {
      const status = (err as { status?: number }).status;
      if (status === 402) {
        setState('tierLimit');
      } else {
        setErrorMsg(t('uploadFailed'));
        setState('error');
      }
    }
  }, [dealId, onRecordingComplete, t]);

  const formatTime = (seconds: number) => {
    const m = Math.floor(seconds / 60);
    const s = seconds % 60;
    return `${m}:${String(s).padStart(2, '0')}`;
  };

  if (state === 'tierLimit') {
    return (
      <div className="rounded-lg border border-amber-200 bg-amber-50 p-3">
        <Typography variant="bodySm" className="text-amber-700">
          {t('upgradeRequired')}
        </Typography>
        <Button variant="secondary" size="sm" className="mt-2" onClick={() => setState('idle')}>
          {t('dismiss')}
        </Button>
      </div>
    );
  }

  if (state === 'error') {
    return (
      <div className="rounded-lg border border-red-200 bg-red-50 p-3">
        <Typography variant="bodySm" className="text-red-700">
          {errorMsg}
        </Typography>
        <Button variant="secondary" size="sm" className="mt-2" onClick={() => setState('idle')}>
          {t('dismiss')}
        </Button>
      </div>
    );
  }

  if (state === 'uploading') {
    return (
      <div className="flex items-center gap-3 rounded-lg border border-slate-200 bg-slate-50 p-3">
        <svg className="h-5 w-5 animate-spin text-accent-500" viewBox="0 0 24 24" fill="none">
          <circle cx="12" cy="12" r="10" stroke="currentColor" strokeOpacity="0.25" strokeWidth="3" />
          <path d="M12 2a10 10 0 0 1 10 10" stroke="currentColor" strokeWidth="3" strokeLinecap="round" />
        </svg>
        <Typography variant="bodySm" className="text-slate-600">
          {t('uploading')}
        </Typography>
      </div>
    );
  }

  if (state === 'recording') {
    return (
      <div className="flex items-center gap-3 rounded-lg border border-red-200 bg-red-50 p-3">
        <div className="h-3 w-3 animate-pulse rounded-full bg-red-500" />
        <Typography variant="bodySm" className="font-medium text-red-700">
          {formatTime(elapsed)}
        </Typography>
        {usage && usage.monthlyLimit > 0 && (
          <Typography variant="bodyXs" className="text-red-500">
            {usage.minutesUsed}/{usage.monthlyLimit} min
          </Typography>
        )}
        <Button variant="danger" size="sm" onClick={stopAndUpload}>
          {t('stop')}
        </Button>
      </div>
    );
  }

  return (
    <Button variant="secondary" size="sm" onClick={startRecording}>
      <svg className="h-4 w-4" fill="none" viewBox="0 0 24 24" strokeWidth={1.5} stroke="currentColor">
        <path strokeLinecap="round" strokeLinejoin="round" d="M12 18.75a6 6 0 0 0 6-6v-1.5m-6 7.5a6 6 0 0 1-6-6v-1.5m6 7.5v3.75m-3.75 0h7.5M12 15.75a3 3 0 0 1-3-3V4.5a3 3 0 1 1 6 0v8.25a3 3 0 0 1-3 3Z" />
      </svg>
      {t('start')}
    </Button>
  );
}
