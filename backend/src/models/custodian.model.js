const { PrismaClient } = require('@prisma/client');

const prisma = new PrismaClient();

class CustodianModel {
  static async findAll({ page = 1, limit = 10, isActive } = {}) {
    const skip = (page - 1) * limit;
    const where = typeof isActive === 'boolean' ? { isActive } : {};

    const [custodians, total] = await Promise.all([
      prisma.custodian.findMany({
        where,
        skip,
        take: limit,
        orderBy: { createdAt: 'desc' },
      }),
      prisma.custodian.count({ where }),
    ]);

    return { custodians, total };
  }

  static async findById(id) {
    return prisma.custodian.findUnique({ where: { id } });
  }

  static async findByLicenseNo(licenseNo) {
    return prisma.custodian.findUnique({ where: { licenseNo } });
  }

  static async create(data) {
    return prisma.custodian.create({
      data: {
        name: data.name,
        address: data.address,
        contact: data.contact,
        licenseNo: data.licenseNo,
      },
    });
  }

  static async update(id, data) {
    return prisma.custodian.update({
      where: { id },
      data: {
        ...(data.name !== undefined && { name: data.name }),
        ...(data.address !== undefined && { address: data.address }),
        ...(data.contact !== undefined && { contact: data.contact }),
        ...(data.licenseNo !== undefined && { licenseNo: data.licenseNo }),
      },
    });
  }

  static async setActive(id, isActive) {
    return prisma.custodian.update({
      where: { id },
      data: { isActive },
    });
  }
}

module.exports = CustodianModel;
