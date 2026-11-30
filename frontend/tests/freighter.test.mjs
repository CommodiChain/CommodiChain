import { describe, it, beforeEach } from 'node:test';
import assert from 'node:assert/strict';

globalThis.window = {};
const { default: freighterService } = await import('../src/services/freighterService.js');

describe('FreighterService', () => {
  beforeEach(() => {
    delete globalThis.window.freighter;
    freighterService.isFreighterAvailable = false;
    freighterService.isConnected = false;
    freighterService.publicKey = null;
    freighterService.network = null;
  });

  it('reports unavailable when window.freighter is missing', async () => {
    const available = await freighterService.checkAvailability();
    assert.equal(available, false);

    const conn = await freighterService.connect();
    assert.equal(conn.success, false);
    assert.match(conn.error, /Freighter is not available/);
  });

  it('connects and disconnects cleanly when window.freighter is mocked', async () => {
    const mockKey = 'GAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAWHF';
    globalThis.window.freighter = {
      isConnected: async () => true,
      getPublicKey: async () => mockKey,
      getNetwork: async () => 'TESTNET',
      connect: async () => {},
    };

    const available = await freighterService.checkAvailability();
    assert.equal(available, true);

    const conn = await freighterService.connect();
    assert.equal(conn.success, true);
    assert.equal(conn.publicKey, mockKey);
    assert.equal(conn.network, 'TESTNET');

    const disc = await freighterService.disconnect();
    assert.equal(disc.success, true);
    assert.equal(freighterService.isConnected, false);
    assert.equal(freighterService.publicKey, null);
  });
});
