import { Router } from 'express';
import { authenticate, authorize } from '../../middlewares/auth.middleware';
import { validate } from '../../middlewares/validate.middleware';
import { asyncHandler } from '../../utils/async-handler';
import {
  createProductSchema,
  listProductsQuerySchema,
  productIdParamSchema,
  updateProductSchema,
} from './products.schema';
import { productsService } from './products.service';

export const productsRouter = Router();

productsRouter.use(authenticate);

productsRouter.get(
  '/',
  validate({ query: listProductsQuerySchema }),
  asyncHandler(async (req, res) => {
    const result = await productsService.list(req.query as never);
    res.status(200).json(result);
  }),
);

productsRouter.get(
  '/:id',
  validate({ params: productIdParamSchema }),
  asyncHandler(async (req, res) => {
    const product = await productsService.getById(String(req.params.id));
    res.status(200).json({ data: product });
  }),
);

productsRouter.post(
  '/',
  authorize('ADMIN', 'MANAGER'),
  validate({ body: createProductSchema }),
  asyncHandler(async (req, res) => {
    const product = await productsService.create(req.body);
    res.status(201).json({ data: product });
  }),
);

productsRouter.patch(
  '/:id',
  authorize('ADMIN', 'MANAGER'),
  validate({ params: productIdParamSchema, body: updateProductSchema }),
  asyncHandler(async (req, res) => {
    const product = await productsService.update(String(req.params.id), req.body);
    res.status(200).json({ data: product });
  }),
);

productsRouter.delete(
  '/:id',
  authorize('ADMIN'),
  validate({ params: productIdParamSchema }),
  asyncHandler(async (req, res) => {
    const product = await productsService.remove(String(req.params.id));
    res.status(200).json({ data: product });
  }),
);
