import { Router } from 'express';
import { authenticate } from '../middleware/authenticate';
import { onboardingController } from '@/features/onboarding/onboarding.controller';

export const onboardingRouter = Router();
onboardingRouter.use(authenticate);

onboardingRouter.get('/', onboardingController.getProgress);
onboardingRouter.post('/advance', onboardingController.advance);
onboardingRouter.post('/complete', onboardingController.complete);
