const { xdr, SorobanRpc } = require('@stellar/stellar-sdk');
const sorobanService = require('../src/services/soroban.service');

const VALID_CONTRACT = 'CAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAFCT4';
const VALID_ADDRESS = 'GAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAWHF';

describe('SorobanService read-only contract queries', () => {
  afterEach(() => {
    jest.restoreAllMocks();
  });

  test('getCustodian simulates get_custodian and returns decoded custodian', async () => {
    const retval = xdr.ScVal.scvMap([
      new xdr.ScMapEntry({
        key: xdr.ScVal.scvSymbol('name'),
        val: xdr.ScVal.scvString('Lagos Vault'),
      }),
    ]);

    jest.spyOn(SorobanRpc.Api, 'isSimulationSuccess').mockReturnValue(true);
    jest.spyOn(sorobanService.server, 'simulateTransaction').mockResolvedValue({
      result: { retval },
    });

    const res = await sorobanService.getCustodian(VALID_CONTRACT, 1);
    expect(res.success).toBe(true);
    expect(res.custodianId).toBe(1);
    expect(res.custodian.name).toBe('Lagos Vault');
  });

  test('checkTransferCompliance returns boolean compliance result', async () => {
    jest.spyOn(SorobanRpc.Api, 'isSimulationSuccess').mockReturnValue(true);
    jest.spyOn(sorobanService.server, 'simulateTransaction').mockResolvedValue({
      result: { retval: xdr.ScVal.scvBool(true) },
    });

    const res = await sorobanService.checkTransferCompliance(
      VALID_CONTRACT,
      VALID_ADDRESS,
      VALID_ADDRESS,
      42
    );
    expect(res).toEqual({
      compliant: true,
      from: VALID_ADDRESS,
      to: VALID_ADDRESS,
      nftId: 42,
      contractAddress: VALID_CONTRACT,
    });
  });

  test('isKycVerified returns verified status', async () => {
    jest.spyOn(SorobanRpc.Api, 'isSimulationSuccess').mockReturnValue(true);
    jest.spyOn(sorobanService.server, 'simulateTransaction').mockResolvedValue({
      result: { retval: xdr.ScVal.scvBool(false) },
    });

    const res = await sorobanService.isKycVerified(VALID_CONTRACT, VALID_ADDRESS);
    expect(res.verified).toBe(false);
    expect(res.address).toBe(VALID_ADDRESS);
  });

  test('isNftFrozen throws descriptive error when simulation fails', async () => {
    jest.spyOn(SorobanRpc.Api, 'isSimulationSuccess').mockReturnValue(false);
    jest.spyOn(sorobanService.server, 'simulateTransaction').mockResolvedValue({
      error: 'Contract not found',
    });

    await expect(sorobanService.isNftFrozen(VALID_CONTRACT, 1)).rejects.toThrow(
      'Failed to check NFT frozen status: Contract not found'
    );
  });
});
