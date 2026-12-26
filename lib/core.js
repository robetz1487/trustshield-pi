/*
 * TrustShield for Pi — shared backend logic.
 * Used by the Vercel serverless functions in api/ and by the local
 * dependency-free server in server.js, so both behave identically.
 *
 * Security notes:
 *  - PI_API_KEY is read ONLY from process.env and never sent to clients.
 *  - Product prices live in this server catalog; approval re-validates the
 *    amount recorded by Pi against the catalog (client amounts are untrusted).
 *  - Approve/complete are idempotent: Pi retries callbacks (~every 10s), so
 *    already-processed paymentIds short-circuit with success.
 *  - Report storage is a local JSON file for development. On serverless
 *    hosts the filesystem is ephemeral — use Vercel KV/Postgres in
 *    production (see DEPLOY.md). We do not pretend otherwise.
 */
'use strict';

const fs = require('fs');
const path = require('path');

const PI_API_BASE = 'https://api.minepi.com/v2';

// Server-side price catalog (Pi). The client displays these prices but the
// server is the source of truth at approval time.
const PRODUCTS = {
  'verification-badge': { amount: 1, memo: 'TrustShield verification badge' },
  'security-review': { amount: 5, memo: 'TrustShield security review' },
  'bounty-funding': { minAmount: 1, memo: 'TrustShield bounty funding' }
};

const DATA_DIR = process.env.TRUSTSHIELD_DATA_DIR ||
  (process.env.VERCEL ? '/tmp/trustshield-data' : path.join(__dirname, '..', 'data'));
const REPORTS_FILE = path.join(DATA_DIR, 'reports.json');
const STATE_FILE = path.join(DATA_DIR, 'payments-state.json');

function readJson(file, fallback) {
  try { return JSON.parse(fs.readFileSync(file, 'utf8')); }
  catch (e) { return fallback; }
}
function writeJson(file, value) {
  try {
    fs.mkdirSync(path.dirname(file), { recursive: true });
    fs.writeFileSync(file, JSON.stringify(value, null, 2));
    return true;
  } catch (e) { return false; }
}

// In-memory idempotency set, backed by a JSON file when writable.
const processed = new Set(readJson(STATE_FILE, []));
function markProcessed(key) {
  processed.add(key);
  writeJson(STATE_FILE, Array.from(processed).slice(-1000));
}

function containsPassphrasePattern(text) {
  if (!text) return false;
  const words = String(text).trim().toLowerCase().split(/\s+/).filter(Boolean);
  if (words.length !== 12 && words.length !== 24) return false;
  return words.every((w) => /^[a-z]{3,10}$/.test(w));
}

async function piFetch(pathname, options) {
  const res = await fetch(PI_API_BASE + pathname, options);
  const text = await res.text();
  let json = null;
  try { json = JSON.parse(text); } catch (e) { /* non-JSON upstream body */ }
  return { status: res.status, ok: res.ok, json };
}

// POST /api/me { accessToken } -> verify with Pi, return { uid, username }
async function handleMe(body) {
  const token = body && body.accessToken;
  if (!token || typeof token !== 'string') {
    return { status: 400, json: { error: 'missing_access_token' } };
  }
  let upstream;
  try {
    upstream = await piFetch('/me', {
      headers: { Authorization: 'Bearer ' + token }
    });
  } catch (e) {
    return { status: 502, json: { error: 'pi_api_unreachable' } };
  }
  if (!upstream.ok || !upstream.json) {
    return { status: 401, json: { error: 'invalid_access_token' } };
  }
  return {
    status: 200,
    json: { uid: upstream.json.uid, username: upstream.json.username }
  };
}

// GET /api/products -> public price catalog (no secrets)
function handleProducts() {
  return { status: 200, json: { products: PRODUCTS } };
}

function validatePaymentAmount(payment) {
  const productId = payment && payment.metadata && payment.metadata.productId;
  const product = PRODUCTS[productId];
  if (!product) return { ok: false, error: 'unknown_product' };
  const amount = Number(payment.amount);
  if (!isFinite(amount) || amount <= 0) return { ok: false, error: 'invalid_amount' };
  if (product.amount != null && amount !== product.amount) {
    return { ok: false, error: 'amount_mismatch' };
  }
  if (product.minAmount != null && amount < product.minAmount) {
    return { ok: false, error: 'amount_below_minimum' };
  }
  return { ok: true, productId };
}

// POST /api/payments/approve { paymentId }
async function handleApprove(body) {
  const paymentId = body && body.paymentId;
  if (!paymentId || typeof paymentId !== 'string') {
    return { status: 400, json: { error: 'missing_payment_id' } };
  }
  if (!process.env.PI_API_KEY) {
    // Fail safe and loud in logs, never crash, never approve blindly.
    console.error('PI_API_KEY is not configured; refusing to approve payment.');
    return { status: 503, json: { error: 'server_not_configured' } };
  }
  if (processed.has('approve:' + paymentId)) {
    return { status: 200, json: { ok: true, idempotent: true } };
  }
  const headers = { Authorization: 'Key ' + process.env.PI_API_KEY };
  let paymentRes;
  try {
    paymentRes = await piFetch('/payments/' + encodeURIComponent(paymentId), { headers });
  } catch (e) {
    return { status: 502, json: { error: 'pi_api_unreachable' } };
  }
  if (!paymentRes.ok || !paymentRes.json) {
    return { status: 502, json: { error: 'payment_lookup_failed' } };
  }
  const check = validatePaymentAmount(paymentRes.json);
  if (!check.ok) {
    return { status: 422, json: { error: check.error } };
  }
  let approveRes;
  try {
    approveRes = await piFetch(
      '/payments/' + encodeURIComponent(paymentId) + '/approve',
      { method: 'POST', headers }
    );
  } catch (e) {
    return { status: 502, json: { error: 'pi_api_unreachable' } };
  }
  if (!approveRes.ok) {
    return { status: 502, json: { error: 'approve_failed' } };
  }
  markProcessed('approve:' + paymentId);
  return { status: 200, json: { ok: true, productId: check.productId } };
}

// POST /api/payments/complete { paymentId, txid }
async function handleComplete(body) {
  const paymentId = body && body.paymentId;
  const txid = body && body.txid;
  if (!paymentId || typeof paymentId !== 'string' || !txid || typeof txid !== 'string') {
    return { status: 400, json: { error: 'missing_payment_id_or_txid' } };
  }
  if (!process.env.PI_API_KEY) {
    console.error('PI_API_KEY is not configured; refusing to complete payment.');
    return { status: 503, json: { error: 'server_not_configured' } };
  }
  if (processed.has('complete:' + paymentId)) {
    return { status: 200, json: { ok: true, idempotent: true } };
  }
  let res;
  try {
    res = await piFetch('/payments/' + encodeURIComponent(paymentId) + '/complete', {
      method: 'POST',
      headers: {
        Authorization: 'Key ' + process.env.PI_API_KEY,
        'Content-Type': 'application/json'
      },
      body: JSON.stringify({ txid })
    });
  } catch (e) {
    return { status: 502, json: { error: 'pi_api_unreachable' } };
  }
  if (!res.ok) {
    return { status: 502, json: { error: 'complete_failed' } };
  }
  markProcessed('complete:' + paymentId);
  // Only now may the purchased feature be granted. Entitlement storage is a
  // production TODO (database); see README limitations.
  return { status: 200, json: { ok: true } };
}

const REPORT_CATEGORIES = ['scam_site', 'impersonation', 'merchant', 'bug', 'other'];

// POST /api/reports { category, target, description, username?, bountyId? }
function handleCreateReport(body) {
  const category = body && body.category;
  const target = body && String(body.target || '').trim();
  const description = body && String(body.description || '').trim();
  if (!REPORT_CATEGORIES.includes(category)) {
    return { status: 400, json: { error: 'invalid_category' } };
  }
  if (!target || target.length > 500 || !description || description.length > 4000) {
    return { status: 400, json: { error: 'invalid_report_fields' } };
  }
  if (containsPassphrasePattern(target) || containsPassphrasePattern(description)) {
    // Never accept or store anything that looks like a wallet passphrase.
    return { status: 422, json: { error: 'passphrase_pattern_blocked' } };
  }
  const report = {
    id: 'r' + Date.now().toString(36) + Math.random().toString(36).slice(2, 8),
    category,
    target,
    description,
    username: body.username ? String(body.username).slice(0, 64) : null,
    bountyId: body.bountyId ? String(body.bountyId).slice(0, 64) : null,
    status: 'received',
    createdAt: new Date().toISOString()
  };
  const reports = readJson(REPORTS_FILE, []);
  reports.push(report);
  const persisted = writeJson(REPORTS_FILE, reports);
  return { status: 201, json: { ok: true, id: report.id, status: report.status, persisted } };
}

// GET /api/reports?username=... -> that user's reports (status tracking)
function handleListReports(query) {
  const username = query && query.username;
  if (!username) return { status: 400, json: { error: 'missing_username' } };
  const reports = readJson(REPORTS_FILE, [])
    .filter((r) => r.username === username)
    .map((r) => ({ id: r.id, category: r.category, target: r.target, status: r.status, createdAt: r.createdAt }));
  return { status: 200, json: { reports } };
}

module.exports = {
  PRODUCTS,
  handleMe,
  handleProducts,
  handleApprove,
  handleComplete,
  handleCreateReport,
  handleListReports,
  _validatePaymentAmount: validatePaymentAmount,
  _containsPassphrasePattern: containsPassphrasePattern
};
