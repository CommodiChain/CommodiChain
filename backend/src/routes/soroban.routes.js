const express = require('express');
const sorobanController = require('../controllers/soroban.controller');

const router = express.Router();

router.get('/status', sorobanController.getStatus);
router.get('/nft/:nftId', sorobanController.getNFT);
router.get('/custodian/:custodianId', sorobanController.getCustodian);

module.exports = router;
