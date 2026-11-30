const sorobanService = require('../services/soroban.service');

class SorobanController {
  getStatus(req, res) {
    res.json({
      success: true,
      data: {
        network: process.env.STELLAR_NETWORK || 'testnet',
        rpcUrl: sorobanService.rpcUrl,
        contracts: {
          commodityNft: process.env.COMMODITY_NFT_CONTRACT || null,
          custodianRegistry: process.env.CUSTODIAN_REGISTRY_CONTRACT || null,
          complianceEngine: process.env.COMPLIANCE_ENGINE_CONTRACT || null,
        },
      },
    });
  }

  async getNFT(req, res) {
    try {
      const contractAddress = process.env.COMMODITY_NFT_CONTRACT;
      if (!contractAddress) {
        return res.status(503).json({
          success: false,
          error: 'COMMODITY_NFT_CONTRACT is not configured',
        });
      }

      const nftId = parseInt(req.params.nftId, 10);
      if (Number.isNaN(nftId) || nftId < 1) {
        return res.status(400).json({ success: false, error: 'Invalid NFT ID' });
      }

      const nft = await sorobanService.getNFT(contractAddress, nftId);
      res.json({ success: true, data: nft });
    } catch (error) {
      console.error('Error fetching Soroban NFT:', error);
      res.status(500).json({ success: false, error: error.message });
    }
  }

  async getCustodian(req, res) {
    try {
      const contractAddress = process.env.CUSTODIAN_REGISTRY_CONTRACT;
      if (!contractAddress) {
        return res.status(503).json({
          success: false,
          error: 'CUSTODIAN_REGISTRY_CONTRACT is not configured',
        });
      }

      const custodianId = parseInt(req.params.custodianId, 10);
      if (Number.isNaN(custodianId) || custodianId < 1) {
        return res.status(400).json({ success: false, error: 'Invalid custodian ID' });
      }

      const custodian = await sorobanService.getCustodian(contractAddress, custodianId);
      res.json({ success: true, data: custodian });
    } catch (error) {
      console.error('Error fetching Soroban custodian:', error);
      res.status(500).json({ success: false, error: error.message });
    }
  }
}

module.exports = new SorobanController();
