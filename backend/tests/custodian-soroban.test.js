const request = require('supertest');
const jwt = require('jsonwebtoken');

process.env.JWT_SECRET = 'test-jwt-secret';

const mockPrisma = {
  user: { findUnique: jest.fn(), create: jest.fn(), update: jest.fn() },
  authSession: { deleteMany: jest.fn(), create: jest.fn(), findUnique: jest.fn(), updateMany: jest.fn() },
  custodian: { findMany: jest.fn(), count: jest.fn(), findUnique: jest.fn(), create: jest.fn(), update: jest.fn() },
};

jest.mock('@prisma/client', () => ({
  PrismaClient: jest.fn(() => mockPrisma),
}));

jest.mock('../src/models/custodian.model', () => ({
  findAll: jest.fn(),
  findById: jest.fn(),
  findByLicenseNo: jest.fn(),
  create: jest.fn(),
  update: jest.fn(),
  setActive: jest.fn(),
}));

jest.mock('../src/services/soroban.service', () => ({
  rpcUrl: 'https://rpc.testnet.stellar.org',
  getNFT: jest.fn(),
  getCustodian: jest.fn(),
  checkTransferCompliance: jest.fn(),
  isKycVerified: jest.fn(),
  isNftFrozen: jest.fn(),
}));

const app = require('../src/app');
const CustodianModel = require('../src/models/custodian.model');
const sorobanService = require('../src/services/soroban.service');

const VALID_PUBLIC_KEY = 'GAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAWHF';

function authHeaderFor(role = 'ADMIN') {
  const token = jwt.sign(
    { id: 'user-1', stellarPublicKey: VALID_PUBLIC_KEY, role },
    process.env.JWT_SECRET,
    { expiresIn: '1h' }
  );
  mockPrisma.authSession.findUnique.mockResolvedValue({
    token,
    isActive: true,
    expiresAt: new Date(Date.now() + 3600 * 1000),
    user: { id: 'user-1', stellarPublicKey: VALID_PUBLIC_KEY, role },
  });
  return `Bearer ${token}`;
}

describe('Custodian & Soroban API Routes', () => {
  afterEach(() => {
    delete process.env.COMMODITY_NFT_CONTRACT;
    delete process.env.CUSTODIAN_REGISTRY_CONTRACT;
    delete process.env.COMPLIANCE_ENGINE_CONTRACT;
  });

  describe('Custodian routes', () => {
    test('GET /api/custodian returns paginated list', async () => {
      CustodianModel.findAll.mockResolvedValue({
        custodians: [{ id: 'cust-1', name: 'Lagos Vault', licenseNo: 'LIC-001' }],
        total: 1,
      });

      const res = await request(app).get('/api/custodian');
      expect(res.status).toBe(200);
      expect(res.body.success).toBe(true);
      expect(res.body.data.custodians).toHaveLength(1);
      expect(res.body.data.pagination.total).toBe(1);
    });

    test('GET /api/custodian/:id returns 404 when missing and 200 when found', async () => {
      CustodianModel.findById.mockResolvedValueOnce(null);
      const notFound = await request(app).get('/api/custodian/missing');
      expect(notFound.status).toBe(404);

      CustodianModel.findById.mockResolvedValueOnce({ id: 'cust-1', name: 'Lagos Vault' });
      const found = await request(app).get('/api/custodian/cust-1');
      expect(found.status).toBe(200);
      expect(found.body.data.name).toBe('Lagos Vault');
    });

    test('POST /api/custodian enforces auth and ADMIN role', async () => {
      const unauth = await request(app).post('/api/custodian').send({});
      expect(unauth.status).toBe(401);

      const forbidden = await request(app)
        .post('/api/custodian')
        .set('Authorization', authHeaderFor('USER'))
        .send({ name: 'X', address: 'Y', contact: 'Z', licenseNo: 'L1' });
      expect(forbidden.status).toBe(403);
    });

    test('POST /api/custodian validates and creates custodian for ADMIN', async () => {
      const invalid = await request(app)
        .post('/api/custodian')
        .set('Authorization', authHeaderFor('ADMIN'))
        .send({ name: 'Only Name' });
      expect(invalid.status).toBe(400);

      CustodianModel.findByLicenseNo.mockResolvedValue(null);
      CustodianModel.create.mockResolvedValue({
        id: 'cust-2',
        name: 'Abuja Depository',
        address: 'Plot 4',
        contact: '+234',
        licenseNo: 'LIC-002',
      });

      const created = await request(app)
        .post('/api/custodian')
        .set('Authorization', authHeaderFor('ADMIN'))
        .send({
          name: 'Abuja Depository',
          address: 'Plot 4',
          contact: '+234',
          licenseNo: 'LIC-002',
        });
      expect(created.status).toBe(201);
      expect(created.body.data.licenseNo).toBe('LIC-002');
    });

    test('PATCH /api/custodian/:id/status toggles isActive', async () => {
      CustodianModel.findById.mockResolvedValue({ id: 'cust-1', isActive: true });
      CustodianModel.setActive.mockResolvedValue({ id: 'cust-1', isActive: false });

      const res = await request(app)
        .patch('/api/custodian/cust-1/status')
        .set('Authorization', authHeaderFor('ADMIN'))
        .send({ isActive: false });

      expect(res.status).toBe(200);
      expect(res.body.data.isActive).toBe(false);
    });
  });

  describe('Soroban routes', () => {
    test('GET /api/soroban/status returns RPC URL and contract config', async () => {
      const res = await request(app).get('/api/soroban/status');
      expect(res.status).toBe(200);
      expect(res.body.success).toBe(true);
      expect(res.body.data.rpcUrl).toBe('https://rpc.testnet.stellar.org');
      expect(res.body.data.contracts).toHaveProperty('commodityNft');
    });

    test('GET /api/soroban/nft/:nftId returns 503 when unconfigured and 200 when configured', async () => {
      const unconfigured = await request(app).get('/api/soroban/nft/1');
      expect(unconfigured.status).toBe(503);

      process.env.COMMODITY_NFT_CONTRACT = 'CAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAFCT4';
      sorobanService.getNFT.mockResolvedValue({ id: 1, commodity_type: 'Gold' });

      const configured = await request(app).get('/api/soroban/nft/1');
      expect(configured.status).toBe(200);
      expect(configured.body.data.commodity_type).toBe('Gold');
    });

    test('GET /api/soroban/custodian/:custodianId handles unconfigured, invalid, and configured', async () => {
      const unconfigured = await request(app).get('/api/soroban/custodian/1');
      expect(unconfigured.status).toBe(503);

      process.env.CUSTODIAN_REGISTRY_CONTRACT = 'CAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAFCT4';
      const invalid = await request(app).get('/api/soroban/custodian/0');
      expect(invalid.status).toBe(400);

      sorobanService.getCustodian.mockResolvedValue({ success: true, custodianId: 1, custodian: { name: 'Vault' } });
      const configured = await request(app).get('/api/soroban/custodian/1');
      expect(configured.status).toBe(200);
      expect(configured.body.data.custodian.name).toBe('Vault');
    });

    test('GET /api/soroban/compliance/check validates and queries compliance', async () => {
      const unconfigured = await request(app).get('/api/soroban/compliance/check');
      expect(unconfigured.status).toBe(503);

      process.env.COMPLIANCE_ENGINE_CONTRACT = 'CAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAFCT4';
      const invalid = await request(app).get('/api/soroban/compliance/check?from=bad&to=bad&nftId=0');
      expect(invalid.status).toBe(400);

      sorobanService.checkTransferCompliance.mockResolvedValue({
        compliant: true,
        from: VALID_PUBLIC_KEY,
        to: VALID_PUBLIC_KEY,
        nftId: 1,
      });

      const ok = await request(app).get(
        `/api/soroban/compliance/check?from=${VALID_PUBLIC_KEY}&to=${VALID_PUBLIC_KEY}&nftId=1`
      );
      expect(ok.status).toBe(200);
      expect(ok.body.data.compliant).toBe(true);
    });

    test('GET /api/soroban/compliance/kyc/:address validates and returns KYC status', async () => {
      const unconfigured = await request(app).get(`/api/soroban/compliance/kyc/${VALID_PUBLIC_KEY}`);
      expect(unconfigured.status).toBe(503);

      process.env.COMPLIANCE_ENGINE_CONTRACT = 'CAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAFCT4';
      const invalid = await request(app).get('/api/soroban/compliance/kyc/not-a-key');
      expect(invalid.status).toBe(400);

      sorobanService.isKycVerified.mockResolvedValue({ verified: true, address: VALID_PUBLIC_KEY });
      const ok = await request(app).get(`/api/soroban/compliance/kyc/${VALID_PUBLIC_KEY}`);
      expect(ok.status).toBe(200);
      expect(ok.body.data.verified).toBe(true);
    });

    test('GET /api/soroban/compliance/nft/:nftId/frozen validates and returns freeze status', async () => {
      const unconfigured = await request(app).get('/api/soroban/compliance/nft/1/frozen');
      expect(unconfigured.status).toBe(503);

      process.env.COMPLIANCE_ENGINE_CONTRACT = 'CAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAFCT4';
      const invalid = await request(app).get('/api/soroban/compliance/nft/abc/frozen');
      expect(invalid.status).toBe(400);

      sorobanService.isNftFrozen.mockResolvedValue({ frozen: false, nftId: 1 });
      const ok = await request(app).get('/api/soroban/compliance/nft/1/frozen');
      expect(ok.status).toBe(200);
      expect(ok.body.data.frozen).toBe(false);
    });
  });
});
