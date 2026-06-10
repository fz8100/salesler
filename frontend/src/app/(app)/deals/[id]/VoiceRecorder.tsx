'use client';

import { useState, useRef, useCallback, useEffect } from 'react';
import { useTranslations } from 'next-intl';
import {
  Mic,
  Loader2,
  AlertTriangle,
  Square,
  XCircle,
  Pause,
  Play,
} from 'lucide-react';
import {
  useGetVoiceUsageQuery,
  useStartVoiceUploadMutation,
  useFinalizeVoiceUploadMutation,
} from '@/store/api/dealsApi';
import Button from '@/components/Button';
import Typography from '@/components/Typography';
import Badge from '@/components/Badge';

interface VoiceRecorderProps {
  dealId: string;
  onRecordingComplete: () => void;
}

type RecordingState = 'idle' | 'recording' | 'paused' | 'uploading' | 'error' | 'tierLimit';

export default function VoiceRecorder({ dealId, onRecordingComplete }: VoiceRecorderProps) {
  const t = useTranslations('voice.recorder');

  const [state, setState] = useState<RecordingState>('idle');
  const [elapsed, setElapsed] = useState(0);
  const [errorMsg, setErrorMsg] = useState('');

  const mediaRecorderRef = useRef<MediaRecorder | null>(null);
  const chunksRef = useRef<Blob[]>([]);
  const streamRef = useRef<MediaStream | null>(null);
  const timerRef = useRef<ReturnType<typeof setInterval> | null>(null);
  const startTimeRef = useRef<number>(0);
  const elapsedBeforePauseRef = useRef<number>(0);

  const { data: usageData } = useGetVoiceUsageQuery();
  const [startVoiceUpload] = useStartVoiceUploadMutation();
  const [finalizeVoiceUpload] = useFinalizeVoiceUploadMutation();

  const usage = usageData ?? null;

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

      // H-9: Detect supported MIME type — fall back to audio/mp4 for Safari
      const mimeType = MediaRecorder.isTypeSupported('audio/webm;codecs=opus')
        ? 'audio/webm;codecs=opus'
        : MediaRecorder.isTypeSupported('audio/webm')
          ? 'audio/webm'
          : MediaRecorder.isTypeSupported('audio/mp4')
            ? 'audio/mp4'
            : '';
      const mediaRecorder = new MediaRecorder(stream, mimeType ? { mimeType } : {});
      mediaRecorderRef.current = mediaRecorder;
      chunksRef.current = [];

      mediaRecorder.ondataavailable = (e) => {
        if (e.data.size > 0) chunksRef.current.push(e.data);
      };

      mediaRecorder.start(1000); // Collect data every second
      startTimeRef.current = Date.now();
      elapsedBeforePauseRef.current = 0;
      setState('recording');

      timerRef.current = setInterval(() => {
        setElapsed(elapsedBeforePauseRef.current + Math.floor((Date.now() - startTimeRef.current) / 1000));
      }, 1000);
    } catch {
      setErrorMsg(t('micPermissionDenied'));
      setState('error');
    }
  }, [t]);

  const pauseRecording = useCallback(() => {
    if (!mediaRecorderRef.current || mediaRecorderRef.current.state !== 'recording') return;

    mediaRecorderRef.current.pause();

    // Freeze the timer
    if (timerRef.current) {
      clearInterval(timerRef.current);
      timerRef.current = null;
    }
    elapsedBeforePauseRef.current += Math.floor((Date.now() - startTimeRef.current) / 1000);

    setState('paused');
  }, []);

  const resumeRecording = useCallback(() => {
    if (!mediaRecorderRef.current || mediaRecorderRef.current.state !== 'paused') return;

    mediaRecorderRef.current.resume();

    // Restart the timer from now, accumulated time is already in elapsedBeforePauseRef
    startTimeRef.current = Date.now();
    setState('recording');

    timerRef.current = setInterval(() => {
      setElapsed(elapsedBeforePauseRef.current + Math.floor((Date.now() - startTimeRef.current) / 1000));
    }, 1000);
  }, []);

  const stopAndUpload = useCallback(async () => {
    if (!mediaRecorderRef.current) return;

    // Stop timer
    if (timerRef.current) {
      clearInterval(timerRef.current);
      timerRef.current = null;
    }

    const durationSeconds = state === 'paused'
      ? elapsedBeforePauseRef.current
      : elapsedBeforePauseRef.current + Math.floor((Date.now() - startTimeRef.current) / 1000);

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
      const { memoId, uploadUrl, audioS3Key } = await startVoiceUpload({ dealId }).unwrap();

      // 2. Upload audio to S3 (direct upload — stays as raw fetch)
      // H-10: Use actual MIME type from MediaRecorder instead of hardcoded audio/webm
      const actualMimeType = mediaRecorderRef.current?.mimeType || 'audio/webm';
      const blob = new Blob(chunksRef.current, { type: actualMimeType });

      await fetch(uploadUrl, {
        method: 'PUT',
        headers: { 'Content-Type': actualMimeType },
        body: blob,
      });

      // 3. Finalize -- triggers async processing
      await finalizeVoiceUpload({
        memoId,
        audioS3Key,
        durationSeconds,
        dealId,
      }).unwrap();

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
  }, [dealId, onRecordingComplete, t, startVoiceUpload, finalizeVoiceUpload, state]);

  const formatTime = (seconds: number) => {
    const m = Math.floor(seconds / 60);
    const s = seconds % 60;
    return `${m}:${String(s).padStart(2, '0')}`;
  };

  if (state === 'tierLimit') {
    return (
      <div className="rounded-xl border-2 border-amber-200 bg-amber-50 p-3">
        <div className="flex items-center gap-2">
          <AlertTriangle className="h-4 w-4 text-amber-500" />
          <Typography variant="bodySm" className="text-amber-700">
            {t('upgradeRequired')}
          </Typography>
        </div>
        <Button variant="secondary" size="sm" className="mt-2 transition-all duration-200" onClick={() => setState('idle')}>
          {t('dismiss')}
        </Button>
      </div>
    );
  }

  if (state === 'error') {
    return (
      <div className="rounded-xl border-2 border-red-200 bg-red-50 p-3">
        <div className="flex items-center gap-2">
          <XCircle className="h-4 w-4 text-red-500" />
          <Typography variant="bodySm" className="text-red-700">
            {errorMsg}
          </Typography>
        </div>
        <Button variant="secondary" size="sm" className="mt-2 transition-all duration-200" onClick={() => setState('idle')}>
          {t('dismiss')}
        </Button>
      </div>
    );
  }

  if (state === 'uploading') {
    return (
      <div className="flex items-center gap-3 rounded-xl border-2 border-slate-200 bg-slate-50 p-3">
        <Loader2 className="h-5 w-5 animate-spin text-accent-500" />
        <Typography variant="bodySm" className="text-slate-600">
          {t('uploading')}
        </Typography>
      </div>
    );
  }

  if (state === 'recording') {
    return (
      <div className="flex items-center gap-3 rounded-xl border-2 border-red-200 bg-red-50 p-3">
        <div className="flex h-6 w-6 items-center justify-center rounded-full bg-red-500 animate-pulse">
          <Mic className="h-3 w-3 text-white" />
        </div>
        <Typography variant="bodySm" className="font-medium text-red-700">
          {formatTime(elapsed)}
        </Typography>
        {usage && usage.monthlyLimit > 0 && (
          <Typography variant="bodyXs" className="text-red-500">
            {usage.minutesUsed}/{usage.monthlyLimit} min
          </Typography>
        )}
        <Button variant="secondary" size="sm" onClick={pauseRecording} className="transition-all duration-200">
          <Pause className="h-3.5 w-3.5" />
          {t('pause')}
        </Button>
        <Button variant="danger" size="sm" onClick={stopAndUpload} className="transition-all duration-200">
          <Square className="h-3.5 w-3.5" />
          {t('stop')}
        </Button>
      </div>
    );
  }

  if (state === 'paused') {
    return (
      <div className="flex items-center gap-3 rounded-xl border-2 border-amber-200 bg-amber-50 p-3">
        <div className="flex h-6 w-6 items-center justify-center rounded-full bg-amber-500">
          <Pause className="h-3 w-3 text-white" />
        </div>
        <Typography variant="bodySm" className="font-medium text-amber-700">
          {formatTime(elapsed)}
        </Typography>
        <Badge variant="warning" size="sm">
          {t('paused')}
        </Badge>
        <Button variant="secondary" size="sm" onClick={resumeRecording} className="transition-all duration-200">
          <Play className="h-3.5 w-3.5" />
          {t('resume')}
        </Button>
        <Button variant="danger" size="sm" onClick={stopAndUpload} className="transition-all duration-200">
          <Square className="h-3.5 w-3.5" />
          {t('stop')}
        </Button>
      </div>
    );
  }

  return (
    <Button variant="secondary" size="sm" onClick={startRecording} className="border-2 transition-all duration-200">
      <Mic className="h-4 w-4" />
      {t('start')}
    </Button>
  );
}
