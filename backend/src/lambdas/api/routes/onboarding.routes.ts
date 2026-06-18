import { Router } from 'express';
import { authenticate } from '../middleware/authenticate';
import { onboardingController } from '@/features/onboarding/onboarding.controller';

export const onboardingRouter = Router();
onboardingRouter.use(authenticate);

onboardingRouter.get('/', (req, res, next) => onboardingController.getProgress(req, res, next));
onboardingRouter.post('/advance', (req, res, next) => onboardingController.advance(req, res, next));
onboardingRouter.post('/complete', (req, res, next) => onboardingController.complete(req, res, next));
onboardingRouter.post('/start-sync', (req, res, next) => onboardingController.startSync(req, res, next));
onboardingRouter.post('/feedback', (req, res, next) => onboardingController.submitFeedback(req, res, next));
onboardingRouter.get('/aha-moments', (req, res, next) => onboardingController.getAhaMoments(req, res, next));
onboardingRouter.get('/analytics', (req, res, next) => onboardingController.getStepAnalytics(req, res, next));
