import { z } from 'zod';

export const createProductSchema = z.object({
  sku: z
    .string()
    .min(2)
    .max(40)
    .trim()
    .toUpperCase()
    .regex(/^[A-Z0-9-_]+$/, 'SKU must contain only uppercase letters, numbers, hyphens, and underscores'),
  name: z.string().min(2).max(160).trim(),
  description: z.string().max(1000).trim().optional(),
  category: z.string().min(2).max(80).trim(),
  unitPrice: z.number().int().nonnegative(),
  minStock: z.number().int().nonnegative().default(5),
});

export const updateProductSchema = createProductSchema.partial().extend({
  isActive: z.boolean().optional(),
});

export const listProductsQuerySchema = z.object({
  page: z.coerce.number().int().positive().default(1),
  limit: z.coerce.number().int().positive().max(100).default(20),
  search: z.string().trim().optional(),
  category: z.string().trim().optional(),
});

export const productIdParamSchema = z.object({
  id: z.string().uuid(),
});

export type CreateProductInput = z.infer<typeof createProductSchema>;
export type UpdateProductInput = z.infer<typeof updateProductSchema>;
export type ListProductsQuery = z.infer<typeof listProductsQuerySchema>;
