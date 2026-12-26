/*
 * TrustShield for Pi — local development server (zero dependencies).
 * Serves the static frontend and the same /api/* endpoints as the Vercel
 * serverless functions in api/. Production hosting: Vercel (see DEPLOY.md).
 *
 * Usage:  npm start            (http://localhost:3000)
 *         PORT=8080 npm start
 * Env:    PI_API_KEY — Pi Server API Key (server only, never commit it).
 */
'use strict';

const http = require('http');
const fs = require('fs');
const path = require('path');
const { URL } = require('url');
const core = require('./lib/core');

const ROOT = __dirname;
const PORT = Number(process.env.PORT || 3000);

const MIME = {
  '.html': 'text/html; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.ico': 'image/x-icon',
  '.txt': 'text/plain; charset=utf-8',
  '.webmanifest': 'application/manifest+json'
};

// Files/dirs that must never be served statically.
const BLOCKED = [/^\/(api|lib|test|data|node_modules|\.git)(\/|$)/, /^\/(server\.js|package(-lock)?\.json|\.env.*)$/];

function sendJson(res, status, json) {
  const body = JSON.stringify(json);
  res.writeHead(status, { 'Content-Type': 'application/json; charset=utf-8' });
  res.end(body);
}

function readBody(req) {
  return new Promise((resolve) => {
    let data = '';
    req.on('data', (chunk) => {
      data += chunk;
      if (data.length > 64 * 1024) req.destroy(); // 64 KB cap
    });
    req.on('end', () => {
      try { resolve(data ? JSON.parse(data) : {}); }
      catch (e) { resolve({}); }
    });
    req.on('error', () => resolve({}));
  });
}

async function handleApi(req, res, url) {
  const route = url.pathname;
  if (route === '/api/products' && req.method === 'GET') {
    const out = core.handleProducts();
    return sendJson(res, out.status, out.json);
  }
  if (route === '/api/reports' && req.method === 'GET') {
    const out = core.handleListReports({ username: url.searchParams.get('username') });
    return sendJson(res, out.status, out.json);
  }
  if (req.method !== 'POST') return sendJson(res, 405, { error: 'method_not_allowed' });
  const body = await readBody(req);
  let out;
  if (route === '/api/me') out = await core.handleMe(body);
  else if (route === '/api/payments/approve') out = await core.handleApprove(body);
  else if (route === '/api/payments/complete') out = await core.handleComplete(body);
  else if (route === '/api/reports') out = core.handleCreateReport(body);
  else return sendJson(res, 404, { error: 'not_found' });
  return sendJson(res, out.status, out.json);
}

function serveStatic(req, res, url) {
  let pathname = decodeURIComponent(url.pathname);
  if (pathname === '/') pathname = '/index.html';
  if (BLOCKED.some((re) => re.test(pathname))) {
    res.writeHead(404); return res.end('Not found');
  }
  const filePath = path.normalize(path.join(ROOT, pathname));
  if (!filePath.startsWith(ROOT)) { // path traversal guard
    res.writeHead(403); return res.end('Forbidden');
  }
  fs.readFile(filePath, (err, content) => {
    if (err) { res.writeHead(404); return res.end('Not found'); }
    res.writeHead(200, {
      'Content-Type': MIME[path.extname(filePath)] || 'application/octet-stream',
      'Cache-Control': 'no-cache'
    });
    res.end(content);
  });
}

const server = http.createServer((req, res) => {
  const url = new URL(req.url, 'http://localhost');
  if (url.pathname.startsWith('/api/')) {
    handleApi(req, res, url).catch((err) => {
      console.error('API error:', err);
      sendJson(res, 500, { error: 'internal_error' });
    });
  } else {
    serveStatic(req, res, url);
  }
});

if (require.main === module) {
  server.listen(PORT, () => {
    console.log('TrustShield for Pi running at http://localhost:' + PORT);
    console.log('Demo/mock mode: http://localhost:' + PORT + '/?mock=1');
    if (!process.env.PI_API_KEY) {
      console.log('Note: PI_API_KEY not set — payment approve/complete will refuse safely (503).');
    }
  });
}

module.exports = server;
