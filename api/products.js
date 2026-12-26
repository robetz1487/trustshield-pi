const core = require('../lib/core');
module.exports = async (req, res) => {
  if (req.method !== 'GET') return res.status(405).json({ error: 'method_not_allowed' });
  const out = core.handleProducts();
  res.status(out.status).json(out.json);
};
