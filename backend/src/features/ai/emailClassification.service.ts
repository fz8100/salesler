import { classifyEmail, classifyEmailBatch } from './emailClassification.classifier';
import { storeFeedback } from './emailClassification.storage';
import type { ClassificationResult, ClassifyEmailInput } from './emailClassification.types';

export const emailClassificationService = {
  classifyEmail,
  classifyEmailBatch,
  storeFeedback,
};

// Re-export types so existing imports from './emailClassification.service' still work
export type { ClassificationResult, ClassifyEmailInput };
