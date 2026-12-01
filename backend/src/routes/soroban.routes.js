const express = require('express');
const sorobanController = require('../controllers/soroban.controller');

const router = express.Router();

router.get('/status', sorobanController.getStatus);
router.get('/nft/:nftId', sorobanController.getNFT);
router.get('/custodian/:custodianId', sorobanController.getCustodian);
router.get('/compliance/check', sorobanController.checkTransferCompliance);
router.get('/compliance/kyc/:address', sorobanController.getKycStatus);
router.get('/compliance/nft/:nftId/frozen', sorobanController.getNftFrozenStatus);

module.exports = router;
