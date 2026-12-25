import { Router } from 'express';
import { authenticate, authorize } from '../../middlewares/auth.middleware';
import { validate } from '../../middlewares/validate.middleware';
import { asyncHandler } from '../../utils/async-handler';
import {
  branchIdParamSchema,
  createBranchSchema,
  updateBranchSchema,
} from './branches.schema';
import { branchesService } from './branches.service';

export const branchesRouter = Router();

branchesRouter.use(authenticate);

branchesRouter.get(
  '/',
  asyncHandler(async (req, res) => {
    const includeInactive = req.query.includeInactive === 'true';
    const branches = await branchesService.list(includeInactive);
    res.status(200).json({ data: branches });
  }),
);

branchesRouter.get(
  '/:id',
  validate({ params: branchIdParamSchema }),
  asyncHandler(async (req, res) => {
    const branch = await branchesService.getById(String(req.params.id));
    res.status(200).json({ data: branch });
  }),
);

branchesRouter.post(
  '/',
  authorize('ADMIN'),
  validate({ body: createBranchSchema }),
  asyncHandler(async (req, res) => {
    const branch = await branchesService.create(req.body);
    res.status(201).json({ data: branch });
  }),
);

branchesRouter.patch(
  '/:id',
  authorize('ADMIN', 'MANAGER'),
  validate({ params: branchIdParamSchema, body: updateBranchSchema }),
  asyncHandler(async (req, res) => {
    const branch = await branchesService.update(String(req.params.id), req.body);
    res.status(200).json({ data: branch });
  }),
);

branchesRouter.delete(
  '/:id',
  authorize('ADMIN'),
  validate({ params: branchIdParamSchema }),
  asyncHandler(async (req, res) => {
    const branch = await branchesService.remove(String(req.params.id));
    res.status(200).json({ data: branch });
  }),
);
