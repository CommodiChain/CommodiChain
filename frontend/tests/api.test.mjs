import { describe, it } from 'node:test';
import assert from 'node:assert/strict';

globalThis.localStorage = {
  getItem: () => null,
  setItem: () => {},
  removeItem: () => {},
};
globalThis.window = { location: { href: '' } };

const { default: api, custodianAPI, sorobanAPI } = await import('../src/services/api.js');

describe('Frontend API client', () => {
  it('sorobanAPI compliance and custodian endpoints target expected paths', async () => {
    const calls = [];
    api.defaults.adapter = async (config) => {
      calls.push({ method: config.method, url: config.url, params: config.params });
      return { data: { success: true }, status: 200, statusText: 'OK', headers: {}, config };
    };

    await sorobanAPI.checkTransferCompliance({ from: 'GFROM', to: 'GTO', nftId: 1 });
    await sorobanAPI.getKycStatus('GUSER');
    await sorobanAPI.getNftFrozenStatus(42);
    await custodianAPI.getAll({ limit: 50 });

    assert.equal(calls.length, 4);
    assert.deepEqual(calls[0], {
      method: 'get',
      url: '/soroban/compliance/check',
      params: { from: 'GFROM', to: 'GTO', nftId: 1 },
    });
    assert.equal(calls[1].url, '/soroban/compliance/kyc/GUSER');
    assert.equal(calls[2].url, '/soroban/compliance/nft/42/frozen');
    assert.deepEqual(calls[3], {
      method: 'get',
      url: '/custodian',
      params: { limit: 50 },
    });
  });
});
