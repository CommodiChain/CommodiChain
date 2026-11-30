const ipfsService = require('../src/services/ipfs.service');

describe('IPFSService', () => {
  const sampleCommodity = {
    type: 'Gold',
    weight: '10kg',
    purity: '99.9%',
    origin: 'Nigeria',
    batchId: 'BATCH-001',
    productionDate: '2026-01-15',
  };

  const sampleCustodian = {
    name: 'Lagos Vault Ltd',
    address: '12 Marina Rd, Lagos',
    contact: '+234-800-000-0000',
    licenseNo: 'LIC-001',
  };

  const sampleInspection = {
    inspector: 'SGS Nigeria',
    date: '2026-01-16',
    reportHash: 'QmReportHash',
  };

  test('createCommodityMetadata builds valid metadata with optional imageHash', () => {
    const withoutImage = ipfsService.createCommodityMetadata(
      sampleCommodity,
      sampleCustodian,
      sampleInspection
    );

    expect(withoutImage.name).toBe('Gold Batch #BATCH-001');
    expect(withoutImage.commodity.batchId).toBe('BATCH-001');
    expect(withoutImage.custodian.licenseNo).toBe('LIC-001');
    expect(withoutImage.image).toBeUndefined();
    expect(ipfsService.validateMetadata(withoutImage)).toBe(true);

    const withImage = ipfsService.createCommodityMetadata(
      sampleCommodity,
      sampleCustodian,
      sampleInspection,
      'QmImageHash'
    );

    expect(withImage.image).toBe('ipfs://QmImageHash');
    expect(ipfsService.validateMetadata(withImage)).toBe(true);
  });

  test('validateMetadata returns false when required fields are missing', () => {
    const metadata = ipfsService.createCommodityMetadata(
      sampleCommodity,
      sampleCustodian,
      sampleInspection
    );

    delete metadata.commodity.batchId;
    expect(ipfsService.validateMetadata(metadata)).toBe(false);

    expect(ipfsService.validateMetadata({ name: 'Incomplete' })).toBe(false);
  });
});
