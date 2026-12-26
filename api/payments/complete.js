const core = require('../../lib/core');
module.exports = async (req, res) => {
  if (req.method !== 'POST') return res.status(405).json({ error: 'method_not_allowed' });
  const out = await core.handleComplete(req.body || {});
  res.status(out.status).json(out.json);
};
