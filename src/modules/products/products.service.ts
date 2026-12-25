import { Prisma } from '@prisma/client';
import { prisma } from '../../config/prisma';
import { NotFoundError } from '../../utils/errors';
import { CreateProductInput, ListProductsQuery, UpdateProductInput } from './products.schema';

export const productsService = {
  async list(query: ListProductsQuery) {
    const where: Prisma.ProductWhereInput = { isActive: true };

    if (query.category) {
      where.category = { equals: query.category, mode: 'insensitive' };
    }

    if (query.search) {
      where.OR = [
        { name: { contains: query.search, mode: 'insensitive' } },
        { sku: { contains: query.search, mode: 'insensitive' } },
      ];
    }

    const skip = (query.page - 1) * query.limit;

    const [items, total] = await Promise.all([
      prisma.product.findMany({
        where,
        skip,
        take: query.limit,
        orderBy: { name: 'asc' },
      }),
      prisma.product.count({ where }),
    ]);

    return {
      data: items,
      meta: {
        page: query.page,
        limit: query.limit,
        total,
        totalPages: Math.ceil(total / query.limit),
      },
    };
  },

  async getById(id: string) {
    const product = await prisma.product.findUnique({
      where: { id },
      include: {
        inventory: {
          include: { branch: { select: { id: true, code: true, name: true, city: true } } },
        },
      },
    });
    if (!product) {
      throw new NotFoundError('Product not found');
    }
    return product;
  },

  async create(input: CreateProductInput) {
    return prisma.product.create({ data: input });
  },

  async update(id: string, input: UpdateProductInput) {
    await this.getById(id);
    return prisma.product.update({
      where: { id },
      data: input,
    });
  },

  async remove(id: string) {
    await this.getById(id);
    return prisma.product.update({
      where: { id },
      data: { isActive: false },
    });
  },
};
