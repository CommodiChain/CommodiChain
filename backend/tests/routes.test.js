const request = require('supertest');
const jwt = require('jsonwebtoken');

process.env.JWT_SECRET = 'test-jwt-secret';

const mockPrisma = {
  user: { findUnique: jest.fn(), create: jest.fn(), update: jest.fn() },
  authSession: { deleteMany: jest.fn(), create: jest.fn(), findUnique: jest.fn(), updateMany: jest.fn() },
  commodity: { create: jest.fn(), findUnique: jest.fn(), findMany: jest.fn(), count: jest.fn(), update: jest.fn(), delete: jest.fn() },
  nFT: { create: jest.fn(), findUnique: jest.fn(), findMany: jest.fn(), count: jest.fn(), update: jest.fn() },
  nFTTransaction: { create: jest.fn(), findMany: jest.fn() },
};

jest.mock('@prisma/client', () => ({
  PrismaClient: jest.fn(() => mockPrisma),
}));

jest.mock('../src/models/commodity.model', () => ({
  findByBatchId: jest.fn(),
  create: jest.fn(),
  findByProducer: jest.fn(),
  findAll: jest.fn(),
  getStatistics: jest.fn(),
  updateStatus: jest.fn(),
  updateWithNFT: jest.fn(),
  delete: jest.fn(),
}));

jest.mock('../src/models/nft.model', () => ({
  findByAssetCode: jest.fn(),
  create: jest.fn(),
  createTransaction: jest.fn(),
  findByOwner: jest.fn(),
  getStatistics: jest.fn(),
  getTransactionHistory: jest.fn(),
  updateOwner: jest.fn(),
  burn: jest.fn(),
}));

jest.mock('../src/services/stellar.service', () => ({
  createChallenge: jest.fn(),
  verifyChallenge: jest.fn(),
  mintCommodityNFT: jest.fn(),
  transferNFT: jest.fn(),
  verifyNFTOwnership: jest.fn(),
  burnNFT: jest.fn(),
  buildTransferTransaction: jest.fn(),
  buildBurnTransaction: jest.fn(),
  submitSignedTransaction: jest.fn(),
}));

jest.mock('../src/services/ipfs.service', () => ({
  createCommodityMetadata: jest.fn(),
  validateMetadata: jest.fn(),
  uploadMetadata: jest.fn(),
  getMetadata: jest.fn(),
}));

const app = require('../src/app');
const CommodityModel = require('../src/models/commodity.model');
const NFTModel = require('../src/models/nft.model');
const stellarService = require('../src/services/stellar.service');

const VALID_PUBLIC_KEY = 'GAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAWHF';
const VALID_ISSUER_KEY = 'GBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBX6G';

function authHeaderFor(role = 'USER') {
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

describe('API Routes Integration', () => {
  describe('Auth routes', () => {
    test('POST /api/auth/challenge returns 400 for invalid publicKey', async () => {
      const res = await request(app)
        .post('/api/auth/challenge')
        .send({ publicKey: 'short-key' });

      expect(res.status).toBe(400);
      expect(res.body.success).toBe(false);
    });

    test('POST /api/auth/challenge returns 200 with challenge XDR for valid publicKey', async () => {
      stellarService.createChallenge.mockResolvedValue('AAAA_MOCK_CHALLENGE_XDR');

      const res = await request(app)
        .post('/api/auth/challenge')
        .send({ publicKey: VALID_PUBLIC_KEY });

      expect(res.status).toBe(200);
      expect(res.body.success).toBe(true);
      expect(res.body.data.challenge).toBe('AAAA_MOCK_CHALLENGE_XDR');
      expect(res.body.data.serverPublicKey).toHaveLength(56);
    });

    test('GET /api/auth/profile returns 401 without Bearer token', async () => {
      const res = await request(app).get('/api/auth/profile');

      expect(res.status).toBe(401);
      expect(res.body.success).toBe(false);
    });
  });

  describe('Commodity routes', () => {
    test('POST /api/commodity/register returns 401 without auth', async () => {
      const res = await request(app)
        .post('/api/commodity/register')
        .send({ batchId: 'BATCH-1' });

      expect(res.status).toBe(401);
    });

    test('POST /api/commodity/register returns 400 on missing required fields', async () => {
      const res = await request(app)
        .post('/api/commodity/register')
        .set('Authorization', authHeaderFor('USER'))
        .send({ batchId: 'BATCH-1' });

      expect(res.status).toBe(400);
      expect(res.body.success).toBe(false);
    });

    test('POST /api/commodity/register returns 201 on valid payload', async () => {
      const created = {
        id: 'com-1',
        batchId: 'BATCH-100',
        type: 'Cocoa',
        weight: '500kg',
        origin: 'Ondo, Nigeria',
        producerId: 'user-1',
        status: 'REGISTERED',
      };
      CommodityModel.findByBatchId.mockResolvedValue(null);
      CommodityModel.create.mockResolvedValue(created);

      const res = await request(app)
        .post('/api/commodity/register')
        .set('Authorization', authHeaderFor('USER'))
        .send({
          batchId: 'BATCH-100',
          type: 'Cocoa',
          weight: '500kg',
          origin: 'Ondo, Nigeria',
          producerId: 'user-1',
        });

      expect(res.status).toBe(201);
      expect(res.body.success).toBe(true);
      expect(res.body.data.batchId).toBe('BATCH-100');
    });

    test('PATCH /api/commodity/:batchId/status returns 403 for USER role', async () => {
      const res = await request(app)
        .patch('/api/commodity/BATCH-100/status')
        .set('Authorization', authHeaderFor('USER'))
        .send({ status: 'verified' });

      expect(res.status).toBe(403);
      expect(res.body.success).toBe(false);
    });

    test('GET /api/commodity returns 200 with paginated list', async () => {
      CommodityModel.findAll.mockResolvedValue({
        commodities: [{ id: 'com-1', batchId: 'BATCH-100' }],
        total: 1,
      });
      CommodityModel.getStatistics.mockResolvedValue({ total: 1, byStatus: {} });

      const res = await request(app).get('/api/commodity');

      expect(res.status).toBe(200);
      expect(res.body.success).toBe(true);
      expect(res.body.data.commodities).toHaveLength(1);
      expect(res.body.data.pagination.total).toBe(1);
    });

    test('GET /api/commodity/statistics returns 200 with stats', async () => {
      CommodityModel.getStatistics.mockResolvedValue({
        total: 3,
        byStatus: { registered: 2, verified: 1, stored: 0, transferred: 0, redeemed: 0 },
      });

      const res = await request(app).get('/api/commodity/statistics');

      expect(res.status).toBe(200);
      expect(res.body.success).toBe(true);
      expect(res.body.data.total).toBe(3);
    });

    test('GET /api/commodity/:batchId returns 404 when missing and 200 when found', async () => {
      CommodityModel.findByBatchId.mockResolvedValueOnce(null);
      const notFound = await request(app).get('/api/commodity/UNKNOWN');
      expect(notFound.status).toBe(404);

      CommodityModel.findByBatchId.mockResolvedValueOnce({ id: 'com-1', batchId: 'BATCH-100' });
      const found = await request(app).get('/api/commodity/BATCH-100');
      expect(found.status).toBe(200);
      expect(found.body.data.batchId).toBe('BATCH-100');
    });
  });

  describe('NFT routes', () => {
    test('POST /api/nft/mint returns 401 without auth', async () => {
      const res = await request(app)
        .post('/api/nft/mint')
        .send({ assetCode: 'GOLD01' });

      expect(res.status).toBe(401);
    });

    test('POST /api/nft/mint returns 400 on invalid payload', async () => {
      const res = await request(app)
        .post('/api/nft/mint')
        .set('Authorization', authHeaderFor('USER'))
        .send({ assetCode: 'GOLD01' });

      expect(res.status).toBe(400);
      expect(res.body.success).toBe(false);
    });

    test('POST /api/nft/transfer/prepare returns 200 with unsigned XDR', async () => {
      stellarService.buildTransferTransaction.mockResolvedValue({
        xdr: 'AAAA_UNSIGNED_TRANSFER_XDR',
        networkPassphrase: 'Test SDF Network ; September 2015',
      });

      const res = await request(app)
        .post('/api/nft/transfer/prepare')
        .set('Authorization', authHeaderFor('USER'))
        .send({
          assetCode: 'GOLD01',
          issuer: VALID_ISSUER_KEY,
          fromPublicKey: VALID_PUBLIC_KEY,
          toPublicKey: VALID_ISSUER_KEY,
        });

      expect(res.status).toBe(200);
      expect(res.body.success).toBe(true);
      expect(res.body.data.xdr).toBe('AAAA_UNSIGNED_TRANSFER_XDR');
    });

    test('POST /api/nft/burn/prepare returns 200 with unsigned XDR', async () => {
      stellarService.buildBurnTransaction.mockResolvedValue({
        xdr: 'AAAA_UNSIGNED_BURN_XDR',
        networkPassphrase: 'Test SDF Network ; September 2015',
      });

      const res = await request(app)
        .post('/api/nft/burn/prepare')
        .set('Authorization', authHeaderFor('USER'))
        .send({
          assetCode: 'GOLD01',
          issuer: VALID_ISSUER_KEY,
          ownerPublicKey: VALID_PUBLIC_KEY,
        });

      expect(res.status).toBe(200);
      expect(res.body.success).toBe(true);
      expect(res.body.data.xdr).toBe('AAAA_UNSIGNED_BURN_XDR');
    });

    test('POST /api/nft/submit returns 200 when submitting signed XDR', async () => {
      stellarService.submitSignedTransaction.mockResolvedValue({
        success: true,
        transactionHash: 'txhash123',
        ledger: 42,
      });

      const res = await request(app)
        .post('/api/nft/submit')
        .set('Authorization', authHeaderFor('USER'))
        .send({ signedXdr: 'AAAA_SIGNED_XDR' });

      expect(res.status).toBe(200);
      expect(res.body.success).toBe(true);
      expect(res.body.data.transactionHash).toBe('txhash123');
    });

    test('GET /api/nft/owned/:ownerAddress returns 200', async () => {
      NFTModel.findByOwner.mockResolvedValue([{ id: 'nft-1', assetCode: 'GOLD01' }]);
      NFTModel.getStatistics.mockResolvedValue({ total: 1 });

      const res = await request(app).get(`/api/nft/owned/${VALID_PUBLIC_KEY}`);

      expect(res.status).toBe(200);
      expect(res.body.success).toBe(true);
      expect(res.body.data.nfts).toHaveLength(1);
    });

    test('GET /api/nft/transactions/:assetCode returns 200', async () => {
      NFTModel.getTransactionHistory.mockResolvedValue([
        { id: 'tx-1', transactionType: 'MINTED' },
      ]);

      const res = await request(app).get('/api/nft/transactions/GOLD01');

      expect(res.status).toBe(200);
      expect(res.body.success).toBe(true);
      expect(res.body.data.transactions).toHaveLength(1);
    });
  });
});
