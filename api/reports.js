const core = require('../lib/core');
module.exports = async (req, res) => {
  if (req.method === 'POST') {
    const out = core.handleCreateReport(req.body || {});
    return res.status(out.status).json(out.json);
  }
  if (req.method === 'GET') {
    const out = core.handleListReports(req.query || {});
    return res.status(out.status).json(out.json);
  }
  return res.status(405).json({ error: 'method_not_allowed' });
};
