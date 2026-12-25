import bcrypt from 'bcryptjs';
import { PrismaClient } from '@prisma/client';

const prisma = new PrismaClient();

async function main() {
  console.log('Seeding StockFlow database...');

  const [valdivia, temuco, santiago] = await Promise.all([
    prisma.branch.upsert({
      where: { code: 'VLD-01' },
      update: {},
      create: {
        code: 'VLD-01',
        name: 'Sucursal Valdivia Centro',
        address: 'Av. Ramón Picarte 420',
        city: 'Valdivia',
      },
    }),
    prisma.branch.upsert({
      where: { code: 'TMU-01' },
      update: {},
      create: {
        code: 'TMU-01',
        name: 'Sucursal Temuco Alemania',
        address: 'Av. Alemania 850',
        city: 'Temuco',
      },
    }),
    prisma.branch.upsert({
      where: { code: 'SCL-01' },
      update: {},
      create: {
        code: 'SCL-01',
        name: 'Sucursal Santiago Providencia',
        address: 'Av. Providencia 1920',
        city: 'Santiago',
      },
    }),
  ]);

  const adminPasswordHash = await bcrypt.hash('Admin1234!', 10);
  const managerPasswordHash = await bcrypt.hash('Manager1234!', 10);

  const admin = await prisma.user.upsert({
    where: { email: 'admin@stockflow.cl' },
    update: {},
    create: {
      email: 'admin@stockflow.cl',
      passwordHash: adminPasswordHash,
      name: 'Pablo León',
      role: 'ADMIN',
      branchId: valdivia.id,
    },
  });

  await prisma.user.upsert({
    where: { email: 'manager@stockflow.cl' },
    update: {},
    create: {
      email: 'manager@stockflow.cl',
      passwordHash: managerPasswordHash,
      name: 'Encargado Valdivia',
      role: 'MANAGER',
      branchId: valdivia.id,
    },
  });

  const products = await Promise.all([
    prisma.product.upsert({
      where: { sku: 'KB-MECH-75' },
      update: {},
      create: {
        sku: 'KB-MECH-75',
        name: 'Teclado Mecánico 75% Hot-Swap',
        description: 'Switches táctiles, layout español, USB-C.',
        category: 'Periféricos',
        unitPrice: 64990,
        minStock: 5,
      },
    }),
    prisma.product.upsert({
      where: { sku: 'MON-IPS-27' },
      update: {},
      create: {
        sku: 'MON-IPS-27',
        name: 'Monitor IPS 27" QHD 144Hz',
        description: 'Panel IPS con soporte ajustable y DisplayPort.',
        category: 'Monitores',
        unitPrice: 249990,
        minStock: 3,
      },
    }),
    prisma.product.upsert({
      where: { sku: 'HUB-USBC-8' },
      update: {},
      create: {
        sku: 'HUB-USBC-8',
        name: 'Hub USB-C 8-en-1 HDMI 4K',
        description: 'Power Delivery 100W, Gigabit Ethernet y lector SD.',
        category: 'Accesorios',
        unitPrice: 34990,
        minStock: 10,
      },
    }),
  ]);

  const initialStock = [
    { branchId: valdivia.id, productId: products[0].id, quantity: 20 },
    { branchId: valdivia.id, productId: products[1].id, quantity: 8 },
    { branchId: valdivia.id, productId: products[2].id, quantity: 4 }, // Low stock alert
    { branchId: temuco.id, productId: products[0].id, quantity: 12 },
    { branchId: santiago.id, productId: products[0].id, quantity: 35 },
    { branchId: santiago.id, productId: products[1].id, quantity: 15 },
  ];

  for (const row of initialStock) {
    const existing = await prisma.inventoryItem.findUnique({
      where: { branchId_productId: { branchId: row.branchId, productId: row.productId } },
    });

    if (!existing) {
      await prisma.inventoryItem.create({ data: row });
      await prisma.stockMovement.create({
        data: {
          branchId: row.branchId,
          productId: row.productId,
          userId: admin.id,
          type: 'IN',
          quantity: row.quantity,
          previousQty: 0,
          newQty: row.quantity,
          reason: 'Initial seed inventory',
        },
      });
    }
  }

  console.log('Seed completed successfully.');
}

main()
  .catch((err) => {
    console.error('Seed failed:', err);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
