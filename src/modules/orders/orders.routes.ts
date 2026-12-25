import { Router } from 'express';
import { authenticate, authorize } from '../../middlewares/auth.middleware';
import { validate } from '../../middlewares/validate.middleware';
import { asyncHandler } from '../../utils/async-handler';
import {
  createOrderSchema,
  listOrdersQuerySchema,
  orderIdParamSchema,
  updateOrderStatusSchema,
} from './orders.schema';
import { ordersService } from './orders.service';

export const ordersRouter = Router();

ordersRouter.use(authenticate);

ordersRouter.get(
  '/',
  validate({ query: listOrdersQuerySchema }),
  asyncHandler(async (req, res) => {
    const result = await ordersService.list(req.query as never);
    res.status(200).json(result);
  }),
);

ordersRouter.get(
  '/:id',
  validate({ params: orderIdParamSchema }),
  asyncHandler(async (req, res) => {
    const order = await ordersService.getById(String(req.params.id));
    res.status(200).json({ data: order });
  }),
);

ordersRouter.post(
  '/',
  validate({ body: createOrderSchema }),
  asyncHandler(async (req, res) => {
    const order = await ordersService.create(req.body, req.user!.sub);
    res.status(201).json({ data: order });
  }),
);

ordersRouter.patch(
  '/:id/status',
  authorize('ADMIN', 'MANAGER'),
  validate({ params: orderIdParamSchema, body: updateOrderStatusSchema }),
  asyncHandler(async (req, res) => {
    const order = await ordersService.updateStatus(
      String(req.params.id),
      req.body.status,
      req.user!.sub,
    );
    res.status(200).json({ data: order });
  }),
);
