import bcrypt from 'bcryptjs';
import { prisma } from '../../config/prisma';
import { ConflictError, NotFoundError, UnauthorizedError } from '../../utils/errors';
import {
  hashToken,
  signAccessToken,
  signRefreshToken,
  verifyRefreshToken,
} from '../../utils/jwt';
import { LoginInput, RegisterInput } from './auth.schema';

const BCRYPT_ROUNDS = 10;

function sanitizeUser<T extends { passwordHash: string }>(user: T): Omit<T, 'passwordHash'> {
  const { passwordHash: _removed, ...safe } = user;
  return safe;
}

async function issueTokenPair(user: { id: string; email: string; role: 'ADMIN' | 'MANAGER' | 'STAFF' }) {
  const accessToken = signAccessToken({
    sub: user.id,
    email: user.email,
    role: user.role,
  });

  const { token: refreshToken, expiresAt } = signRefreshToken(user.id);

  await prisma.refreshToken.create({
    data: {
      tokenHash: hashToken(refreshToken),
      userId: user.id,
      expiresAt,
    },
  });

  return { accessToken, refreshToken };
}

export const authService = {
  async register(input: RegisterInput) {
    const existing = await prisma.user.findUnique({ where: { email: input.email } });
    if (existing) {
      throw new ConflictError('An account with this email already exists');
    }

    if (input.branchId) {
      const branch = await prisma.branch.findUnique({ where: { id: input.branchId } });
      if (!branch) {
        throw new NotFoundError('Specified branch does not exist');
      }
    }

    const passwordHash = await bcrypt.hash(input.password, BCRYPT_ROUNDS);

    const user = await prisma.user.create({
      data: {
        email: input.email,
        passwordHash,
        name: input.name,
        role: 'STAFF',
        branchId: input.branchId,
      },
    });

    const tokens = await issueTokenPair(user);
    return {
      user: sanitizeUser(user),
      ...tokens,
    };
  },

  async login(input: LoginInput) {
    const user = await prisma.user.findUnique({ where: { email: input.email } });
    if (!user) {
      throw new UnauthorizedError('Invalid email or password');
    }

    const isValid = await bcrypt.compare(input.password, user.passwordHash);
    if (!isValid) {
      throw new UnauthorizedError('Invalid email or password');
    }

    const tokens = await issueTokenPair(user);
    return {
      user: sanitizeUser(user),
      ...tokens,
    };
  },

  async refresh(refreshToken: string) {
    const payload = verifyRefreshToken(refreshToken);
    const tokenHash = hashToken(refreshToken);

    const stored = await prisma.refreshToken.findUnique({
      where: { tokenHash },
      include: { user: true },
    });

    if (!stored || stored.revokedAt || stored.expiresAt < new Date() || stored.userId !== payload.sub) {
      if (stored && !stored.revokedAt) {
        await prisma.refreshToken.update({
          where: { id: stored.id },
          data: { revokedAt: new Date() },
        });
      }
      throw new UnauthorizedError('Refresh token is invalid, revoked, or expired');
    }

    // Rotate refresh token: revoke old token and issue a fresh pair
    await prisma.refreshToken.update({
      where: { id: stored.id },
      data: { revokedAt: new Date() },
    });

    const tokens = await issueTokenPair(stored.user);
    return {
      user: sanitizeUser(stored.user),
      ...tokens,
    };
  },

  async logout(refreshToken: string) {
    const tokenHash = hashToken(refreshToken);
    await prisma.refreshToken.updateMany({
      where: { tokenHash, revokedAt: null },
      data: { revokedAt: new Date() },
    });
  },

  async me(userId: string) {
    const user = await prisma.user.findUnique({
      where: { id: userId },
      include: { branch: true },
    });
    if (!user) {
      throw new NotFoundError('User not found');
    }
    return sanitizeUser(user);
  },
};
