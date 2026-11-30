const express = require('express');
const { body } = require('express-validator');
const custodianController = require('../controllers/custodian.controller');
const { authenticate, requireRole } = require('../middleware/auth.middleware');

const router = express.Router();

router.get('/', custodianController.listCustodians);
router.get('/:id', custodianController.getCustodian);

router.post(
  '/',
  authenticate,
  requireRole('ADMIN'),
  [
    body('name').notEmpty().withMessage('Name is required'),
    body('address').notEmpty().withMessage('Address is required'),
    body('contact').notEmpty().withMessage('Contact is required'),
    body('licenseNo').notEmpty().withMessage('License number is required'),
  ],
  custodianController.createCustodian
);

router.patch('/:id', authenticate, requireRole('ADMIN'), custodianController.updateCustodian);

router.patch(
  '/:id/status',
  authenticate,
  requireRole('ADMIN'),
  [body('isActive').isBoolean().withMessage('isActive must be a boolean')],
  custodianController.updateCustodianStatus
);

module.exports = router;
