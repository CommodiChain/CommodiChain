const express = require('express');
const cors = require('cors');
const helmet = require('helmet');
const rateLimit = require('express-rate-limit');
require('dotenv').config();

const app = express();
const PORT = process.env.PORT || 3000;

// Middleware
app.use(helmet());
app.use(cors());
app.use(express.json());

// Rate limiting
const limiter = rateLimit({
  windowMs: 15 * 60 * 1000, // 15 minutes
  max: 100 // limit each IP to 100 requests per windowMs
});
app.use(limiter);

// Routes
app.use('/api/nft', require('./routes/nft.routes'));
app.use('/api/commodity', require('./routes/commodity.routes'));
app.use('/api/auth', require('./routes/auth.routes'));
app.use('/api/custodian', require('./routes/custodian.routes'));
app.use('/api/soroban', require('./routes/soroban.routes'));

// Health check
app.get('/health', (req, res) => {
  res.json({
    status: 'OK',
    timestamp: new Date().toISOString(),
    network: process.env.STELLAR_NETWORK || 'testnet'
  });
});

// Error handling middleware
app.use((err, req, res, next) => {
  console.error(err.stack);
  res.status(500).json({ error: 'Something went wrong!' });
});

// 404 handler
app.use('*', (req, res) => {
  res.status(404).json({ error: 'Route not found' });
});

if (require.main === module) {
  app.listen(PORT, () => {
    console.log(`🚀 CommodiChain API server running on port ${PORT}`);
    console.log(`📊 Network: ${process.env.STELLAR_NETWORK}`);
  });
}

module.exports = app;
