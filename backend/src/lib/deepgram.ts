import { env } from './env';
import { logger } from './logger';

interface DeepgramWord {
  word: string;
  start: number;
  end: number;
  confidence: number;
}

interface DeepgramAlternative {
  transcript: string;
  confidence: number;
  words: DeepgramWord[];
}

interface DeepgramResult {
  results: {
    channels: {
      alternatives: DeepgramAlternative[];
    }[];
  };
  metadata: {
    duration: number;
    models: string[];
  };
}

export interface TranscriptionResult {
  transcript: string;
  confidence: number;
  durationSeconds: number;
}

/**
 * Transcribe an audio file using Deepgram's pre-recorded (batch) API.
 * Accepts a URL to the audio file (S3 pre-signed URL).
 * @param audioUrl - Pre-signed URL to the audio file
 * @param language - BCP-47 language code (default: 'en')
 */
export async function transcribeFromUrl(audioUrl: string, language = 'en'): Promise<TranscriptionResult> {
  const response = await fetch(`https://api.deepgram.com/v1/listen?model=nova-2&smart_format=true&punctuate=true&filler_words=false&language=${encodeURIComponent(language)}`, {
    method: 'POST',
    headers: {
      Authorization: `Token ${env.DEEPGRAM_API_KEY}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({ url: audioUrl }),
  });

  if (!response.ok) {
    const text = await response.text();
    logger.error('Deepgram transcription failed', { status: response.status, body: text });
    throw new Error(`Deepgram transcription failed: ${String(response.status)}`);
  }

  const data = (await response.json()) as DeepgramResult;

  // H-41: Null guard on Deepgram response — channels may be missing or empty
  const channel = data.results?.channels?.[0];
  const alternative = channel?.alternatives?.[0];

  if (!alternative) {
    return { transcript: '', confidence: 0, durationSeconds: data.metadata?.duration ?? 0 };
  }

  return {
    transcript: alternative.transcript,
    confidence: alternative.confidence,
    durationSeconds: data.metadata.duration,
  };
}
