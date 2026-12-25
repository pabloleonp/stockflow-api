import { z } from 'zod';

export const listInventoryQuerySchema = z.object({
  branchId: z.string().uuid().optional(),
  productId: z.string().uuid().optional(),
  lowStock: z
    .enum(['true', 'false'])
    .optional()
    .transform((v) => v === 'true'),
});

export const adjustStockSchema = z.object({
  branchId: z.string().uuid(),
  productId: z.string().uuid(),
  type: z.enum(['IN', 'OUT', 'ADJUSTMENT']),
  quantity: z.number().int().nonnegative(),
  reason: z.string().max(300).trim().optional(),
});

export const transferStockSchema = z
  .object({
    fromBranchId: z.string().uuid(),
    toBranchId: z.string().uuid(),
    productId: z.string().uuid(),
    quantity: z.number().int().positive(),
    reason: z.string().max(300).trim().optional(),
  })
  .refine((data) => data.fromBranchId !== data.toBranchId, {
    message: 'Source and destination branches must be different',
    path: ['toBranchId'],
  });

export const listMovementsQuerySchema = z.object({
  branchId: z.string().uuid().optional(),
  productId: z.string().uuid().optional(),
  limit: z.coerce.number().int().positive().max(100).default(50),
});

export type AdjustStockInput = z.infer<typeof adjustStockSchema>;
export type TransferStockInput = z.infer<typeof transferStockSchema>;
export type ListInventoryQuery = z.infer<typeof listInventoryQuerySchema>;
export type ListMovementsQuery = z.infer<typeof listMovementsQuerySchema>;
