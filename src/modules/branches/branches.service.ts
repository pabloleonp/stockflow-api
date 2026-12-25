import { prisma } from '../../config/prisma';
import { NotFoundError } from '../../utils/errors';
import { CreateBranchInput, UpdateBranchInput } from './branches.schema';

export const branchesService = {
  async list(includeInactive = false) {
    return prisma.branch.findMany({
      where: includeInactive ? undefined : { isActive: true },
      orderBy: { name: 'asc' },
    });
  },

  async getById(id: string) {
    const branch = await prisma.branch.findUnique({ where: { id } });
    if (!branch) {
      throw new NotFoundError('Branch not found');
    }
    return branch;
  },

  async create(input: CreateBranchInput) {
    return prisma.branch.create({ data: input });
  },

  async update(id: string, input: UpdateBranchInput) {
    await this.getById(id);
    return prisma.branch.update({
      where: { id },
      data: input,
    });
  },

  async remove(id: string) {
    await this.getById(id);
    return prisma.branch.update({
      where: { id },
      data: { isActive: false },
    });
  },
};
