import { z } from 'zod';

export const createBranchSchema = z.object({
  code: z
    .string()
    .min(2)
    .max(20)
    .trim()
    .toUpperCase()
    .regex(/^[A-Z0-9-]+$/, 'Code must contain only uppercase letters, numbers, and hyphens'),
  name: z.string().min(2).max(120).trim(),
  address: z.string().min(3).max(200).trim(),
  city: z.string().min(2).max(80).trim(),
});

export const updateBranchSchema = createBranchSchema.partial().extend({
  isActive: z.boolean().optional(),
});

export const branchIdParamSchema = z.object({
  id: z.string().uuid(),
});

export type CreateBranchInput = z.infer<typeof createBranchSchema>;
export type UpdateBranchInput = z.infer<typeof updateBranchSchema>;
