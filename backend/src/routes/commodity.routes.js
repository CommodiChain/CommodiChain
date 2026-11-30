const express = require('express');
const router = express.Router();
const commodityController = require('../controllers/commodity.controller');
const { authenticate, requireRole } = require('../middleware/auth.middleware');
const { body } = require('express-validator');

// Register commodity batch
router.post('/register', authenticate, [
  body('batchId').notEmpty().withMessage('Batch ID is required'),
  body('type').notEmpty().withMessage('Commodity type is required'),
  body('weight').notEmpty().withMessage('Weight is required'),
  body('origin').notEmpty().withMessage('Origin is required'),
  body('producerId').notEmpty().withMessage('Producer ID is required')
], commodityController.registerCommodity);

// List all commodities
router.get('/', commodityController.getAllCommodities);

// Get commodity statistics
router.get('/statistics', commodityController.getCommodityStatistics);

// List commodities by producer
router.get('/producer/:producerId', commodityController.getCommoditiesByProducer);

// Get commodity details
router.get('/:batchId', commodityController.getCommodity);

// Update commodity status
router.patch('/:batchId/status', authenticate, requireRole('ADMIN', 'CUSTODIAN', 'INSPECTOR'), [
  body('status').isIn(['registered', 'verified', 'stored', 'transferred', 'redeemed']).withMessage('Invalid status')
], commodityController.updateCommodityStatus);

// Delete commodity
router.delete('/:batchId', authenticate, requireRole('ADMIN', 'USER'), commodityController.deleteCommodity);

module.exports = router;
