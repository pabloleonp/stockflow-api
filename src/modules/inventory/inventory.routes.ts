import { Router } from 'express';
import { authenticate, authorize } from '../../middlewares/auth.middleware';
import { validate } from '../../middlewares/validate.middleware';
import { asyncHandler } from '../../utils/async-handler';
import {
  adjustStockSchema,
  listInventoryQuerySchema,
  listMovementsQuerySchema,
  transferStockSchema,
} from './inventory.schema';
import { inventoryService } from './inventory.service';

export const inventoryRouter = Router();

inventoryRouter.use(authenticate);

inventoryRouter.get(
  '/',
  validate({ query: listInventoryQuerySchema }),
  asyncHandler(async (req, res) => {
    const items = await inventoryService.list(req.query as never);
    res.status(200).json({ data: items });
  }),
);

inventoryRouter.post(
  '/adjust',
  authorize('ADMIN', 'MANAGER'),
  validate({ body: adjustStockSchema }),
  asyncHandler(async (req, res) => {
    const result = await inventoryService.adjust(req.body, req.user!.sub);
    res.status(200).json({ data: result });
  }),
);

inventoryRouter.post(
  '/transfer',
  authorize('ADMIN', 'MANAGER'),
  validate({ body: transferStockSchema }),
  asyncHandler(async (req, res) => {
    const result = await inventoryService.transfer(req.body, req.user!.sub);
    res.status(200).json({ data: result });
  }),
);

inventoryRouter.get(
  '/movements',
  validate({ query: listMovementsQuerySchema }),
  asyncHandler(async (req, res) => {
    const movements = await inventoryService.listMovements(req.query as never);
    res.status(200).json({ data: movements });
  }),
);
