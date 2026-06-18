import { Router } from 'express';
import { authenticate } from '../middleware/authenticate';
import { searchController } from '@/features/search/search.controller';

export const searchRouter = Router();
searchRouter.use(authenticate);

searchRouter.get('/', (req, res, next) => searchController.search(req, res, next));
