const { validationResult } = require('express-validator');
const CustodianModel = require('../models/custodian.model');

class CustodianController {
  async listCustodians(req, res) {
    try {
      const page = parseInt(req.query.page || 1);
      const limit = parseInt(req.query.limit || 10);
      const isActive =
        req.query.isActive !== undefined ? req.query.isActive === 'true' : undefined;

      const { custodians, total } = await CustodianModel.findAll({ page, limit, isActive });

      res.json({
        success: true,
        data: {
          custodians,
          pagination: { page, limit, total },
        },
      });
    } catch (error) {
      console.error('Error listing custodians:', error);
      res.status(500).json({ success: false, error: error.message });
    }
  }

  async getCustodian(req, res) {
    try {
      const custodian = await CustodianModel.findById(req.params.id);
      if (!custodian) {
        return res.status(404).json({ success: false, error: 'Custodian not found' });
      }
      res.json({ success: true, data: custodian });
    } catch (error) {
      console.error('Error getting custodian:', error);
      res.status(500).json({ success: false, error: error.message });
    }
  }

  async createCustodian(req, res) {
    try {
      const errors = validationResult(req);
      if (!errors.isEmpty()) {
        return res.status(400).json({ success: false, errors: errors.array() });
      }

      const existing = await CustodianModel.findByLicenseNo(req.body.licenseNo);
      if (existing) {
        return res.status(409).json({
          success: false,
          error: 'Custodian with this license number already exists',
        });
      }

      const custodian = await CustodianModel.create(req.body);
      res.status(201).json({ success: true, data: custodian });
    } catch (error) {
      console.error('Error creating custodian:', error);
      res.status(500).json({ success: false, error: error.message });
    }
  }

  async updateCustodian(req, res) {
    try {
      const existing = await CustodianModel.findById(req.params.id);
      if (!existing) {
        return res.status(404).json({ success: false, error: 'Custodian not found' });
      }

      const updated = await CustodianModel.update(req.params.id, req.body);
      res.json({ success: true, data: updated });
    } catch (error) {
      console.error('Error updating custodian:', error);
      res.status(500).json({ success: false, error: error.message });
    }
  }

  async updateCustodianStatus(req, res) {
    try {
      const errors = validationResult(req);
      if (!errors.isEmpty()) {
        return res.status(400).json({ success: false, errors: errors.array() });
      }

      const existing = await CustodianModel.findById(req.params.id);
      if (!existing) {
        return res.status(404).json({ success: false, error: 'Custodian not found' });
      }

      const updated = await CustodianModel.setActive(req.params.id, req.body.isActive);
      res.json({ success: true, data: updated });
    } catch (error) {
      console.error('Error updating custodian status:', error);
      res.status(500).json({ success: false, error: error.message });
    }
  }
}

module.exports = new CustodianController();
