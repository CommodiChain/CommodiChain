const express = require('express');
const router = express.Router();
const nftController = require('../controllers/nft.controller');
const { authenticate } = require('../middleware/auth.middleware');
const { body } = require('express-validator');

// Mint NFT
router.post('/mint', authenticate, [
  body('assetCode').notEmpty().withMessage('Asset code is required'),
  body('commodityDetails').notEmpty().withMessage('Commodity details are required'),
  body('custodian').notEmpty().withMessage('Custodian information is required'),
  body('receiverPublicKey').isLength({ min: 56, max: 56 }).withMessage('Valid Stellar public key is required')
], nftController.mintNFT);

// Prepare unsigned transfer XDR for client-side signing
router.post('/transfer/prepare', authenticate, [
  body('assetCode').notEmpty().withMessage('Asset code is required'),
  body('issuer').isLength({ min: 56, max: 56 }).withMessage('Valid issuer public key is required'),
  body('fromPublicKey').isLength({ min: 56, max: 56 }).withMessage('Valid sender public key is required'),
  body('toPublicKey').isLength({ min: 56, max: 56 }).withMessage('Valid recipient public key is required')
], nftController.prepareTransfer);

// Transfer Ownership
router.post('/transfer', authenticate, [
  body('assetCode').notEmpty().withMessage('Asset code is required'),
  body('issuer').notEmpty().withMessage('Issuer is required'),
  body('fromSecret').notEmpty().withMessage('From secret key is required'),
  body('toPublicKey').isLength({ min: 56, max: 56 }).withMessage('Valid Stellar public key is required')
], nftController.transferOwnership);

// Verify Ownership
router.get('/verify/:assetCode/:issuer', nftController.verifyOwnership);

// Prepare unsigned burn XDR for client-side signing
router.post('/burn/prepare', authenticate, [
  body('assetCode').notEmpty().withMessage('Asset code is required'),
  body('issuer').isLength({ min: 56, max: 56 }).withMessage('Valid issuer public key is required'),
  body('ownerPublicKey').isLength({ min: 56, max: 56 }).withMessage('Valid owner public key is required')
], nftController.prepareBurn);

// Burn/Redeem NFT
router.post('/burn', authenticate, [
  body('assetCode').notEmpty().withMessage('Asset code is required'),
  body('issuer').notEmpty().withMessage('Issuer is required'),
  body('ownerSecret').notEmpty().withMessage('Owner secret key is required')
], nftController.burnNFT);

// Submit client-signed XDR
router.post('/submit', authenticate, [
  body('signedXdr').notEmpty().withMessage('Signed XDR is required')
], nftController.submitSignedTransaction);

// Get NFTs owned by address
router.get('/owned/:ownerAddress', nftController.getOwnedNFTs);

// Get NFT transaction history
router.get('/transactions/:assetCode', nftController.getTransactionHistory);

module.exports = router;
