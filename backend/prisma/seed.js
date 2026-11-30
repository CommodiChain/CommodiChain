const { PrismaClient } = require('@prisma/client');

const prisma = new PrismaClient();

async function main() {
  const admin = await prisma.user.upsert({
    where: { stellarPublicKey: 'GAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAWHF' },
    update: {},
    create: {
      stellarPublicKey: 'GAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAWHF',
      email: 'admin@commodichain.com',
      name: 'CommodiChain Admin',
      role: 'ADMIN',
    },
  });

  const producer = await prisma.user.upsert({
    where: { stellarPublicKey: 'GBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBX6G' },
    update: {},
    create: {
      stellarPublicKey: 'GBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBX6G',
      email: 'producer@commodichain.com',
      name: 'Zamfara Gold Producers',
      role: 'USER',
    },
  });

  const custodian = await prisma.custodian.upsert({
    where: { licenseNo: 'CUST-NG-001' },
    update: {},
    create: {
      name: 'Lagos Bullion Vault Ltd',
      address: '12 Marina Road, Lagos, Nigeria',
      contact: '+234-800-000-0001',
      licenseNo: 'CUST-NG-001',
      isActive: true,
    },
  });

  const inspector = await prisma.inspector.upsert({
    where: { licenseNo: 'INSP-NG-001' },
    update: {},
    create: {
      name: 'Amina Bello',
      organization: 'Bureau Veritas Nigeria',
      contact: 'inspect@bv-ng.example.com',
      licenseNo: 'INSP-NG-001',
      isActive: true,
    },
  });

  await prisma.commodity.upsert({
    where: { batchId: 'GOLD-NG-2026-001' },
    update: {},
    create: {
      batchId: 'GOLD-NG-2026-001',
      type: 'Gold',
      weight: '10kg',
      purity: '99.9%',
      origin: 'Zamfara State, Nigeria',
      productionDate: new Date('2026-01-15T00:00:00Z'),
      status: 'VERIFIED',
      producerId: producer.id,
      custodianId: custodian.id,
      inspectorId: inspector.id,
      inspectionDate: new Date('2026-01-17T00:00:00Z'),
    },
  });

  console.log('Seeded CommodiChain database:', {
    adminId: admin.id,
    producerId: producer.id,
    custodianId: custodian.id,
    inspectorId: inspector.id,
  });
}

main()
  .catch((error) => {
    console.error('Error seeding database:', error);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
