/*
 * TrustShield for Pi — Pi SDK integration.
 *
 * Rules followed (Pi developer documentation):
 *  - SDK loaded from https://sdk.minepi.com/pi-sdk.js (in index.html).
 *  - Pi.init({ version: '2.0' }) in production; sandbox:true only when the
 *    config asks for it (?sandbox=1 — see config.js / DEPLOY.md).
 *  - Login is Pi Authentication only. The access token is verified by our
 *    backend (POST /api/me -> GET https://api.minepi.com/v2/me).
 *  - Payments are user-to-app via Pi.createPayment; our backend approves and
 *    completes them with the Server API Key (never present in this file).
 *  - Outside Pi Browser (or if the SDK fails) the app runs in a clearly
 *    labelled demo mode: everything except sign-in/payment still works.
 *  - Mock SDK activates ONLY with ?mock=1 (local testing) and is labelled.
 */
(function (global) {
  'use strict';
  var cfg = global.TrustShieldConfig || { sandbox: false, mock: false, apiBase: '' };

  var state = {
    ready: false,
    demo: true,          // until Pi SDK init succeeds inside Pi Browser
    mock: false,
    user: null,          // { uid, username }
    accessToken: null
  };

  function inPiBrowser() {
    return /PiBrowser/i.test(global.navigator ? global.navigator.userAgent : '');
  }

  function installMock() {
    // Local-test double. Only reached with ?mock=1; UI shows the demo banner.
    state.mock = true;
    global.Pi = {
      init: function () {},
      authenticate: function () {
        return Promise.resolve({
          accessToken: 'mock-token-for-local-testing',
          user: { uid: 'mock-uid', username: 'demo_pioneer' }
        });
      },
      createPayment: function (paymentData, callbacks) {
        var id = 'mock-payment-' + Date.now();
        setTimeout(function () { callbacks.onReadyForServerApproval(id); }, 50);
        setTimeout(function () { callbacks.onReadyForServerCompletion(id, 'mock-txid'); }, 150);
        return Promise.resolve({ identifier: id });
      }
    };
  }

  function api(path, body) {
    return fetch(cfg.apiBase + path, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(body || {})
    }).then(function (res) {
      return res.json().catch(function () { return {}; }).then(function (json) {
        if (!res.ok) throw new Error(json.error || ('HTTP ' + res.status));
        return json;
      });
    });
  }

  function init() {
    if (cfg.mock) installMock();
    if (!global.Pi || typeof global.Pi.init !== 'function') {
      state.demo = true;
      return state;
    }
    try {
      global.Pi.init(cfg.sandbox ? { version: '2.0', sandbox: true } : { version: '2.0' });
      state.ready = true;
      // The SDK script also loads in normal browsers, but authentication and
      // payments only work inside Pi Browser. Label demo mode accordingly.
      state.demo = !inPiBrowser() && !cfg.mock ? true : state.mock;
      if (cfg.mock) state.demo = true; // mock is always labelled demo
    } catch (e) {
      state.demo = true;
      state.ready = false;
    }
    return state;
  }

  function onIncompletePaymentFound(payment) {
    // A previous payment was approved but not completed: ask our backend to
    // complete it so the user is not left hanging (Pi docs recommendation).
    if (!payment || !payment.identifier) return;
    var txid = payment.transaction && payment.transaction.txid;
    if (txid) {
      api('/api/payments/complete', { paymentId: payment.identifier, txid: txid })
        .catch(function () { /* will retry on next sign-in */ });
    }
  }

  function signIn() {
    if (!state.ready || !global.Pi) return Promise.reject(new Error('sdk_unavailable'));
    return global.Pi.authenticate(['username', 'payments'], onIncompletePaymentFound)
      .then(function (auth) {
        state.accessToken = auth.accessToken;
        state.user = auth.user;
        // Verify the token server-side before trusting the username.
        return api('/api/me', { accessToken: auth.accessToken })
          .then(function (verified) {
            if (verified && verified.username) {
              state.user = { uid: verified.uid, username: verified.username };
            }
            state.demo = state.mock;
            return state.user;
          })
          .catch(function (err) {
            // In mock mode there is no real backend token to verify.
            if (state.mock) return state.user;
            state.user = null;
            state.accessToken = null;
            throw err;
          });
      });
  }

  function signOut() {
    state.user = null;
    state.accessToken = null;
  }

  /*
   * User-to-app payment. `productId` must exist in the server catalog;
   * the server re-validates the amount against that catalog on approval,
   * so a tampered client amount cannot buy a badge/review at a discount.
   */
  function pay(productId, amount, memo) {
    if (state.demo && !state.mock) return Promise.reject(new Error('demo_mode'));
    if (!global.Pi || !global.Pi.createPayment) return Promise.reject(new Error('sdk_unavailable'));
    return new Promise(function (resolve, reject) {
      global.Pi.createPayment(
        { amount: amount, memo: memo, metadata: { productId: productId } },
        {
          onReadyForServerApproval: function (paymentId) {
            api('/api/payments/approve', { paymentId: paymentId })
              .catch(function (err) {
                // Pi retries this callback roughly every 10s; our endpoint
                // is idempotent, so a transient failure can recover.
                if (!state.mock) console.warn('approve pending', err.message);
              });
          },
          onReadyForServerCompletion: function (paymentId, txid) {
            api('/api/payments/complete', { paymentId: paymentId, txid: txid })
              .then(function () { resolve({ paymentId: paymentId, txid: txid }); })
              .catch(function (err) {
                if (state.mock) resolve({ paymentId: paymentId, txid: txid, mock: true });
                else reject(err);
              });
          },
          onCancel: function () { reject(new Error('cancelled')); },
          onError: function (error) { reject(error instanceof Error ? error : new Error('payment_error')); }
        }
      );
    });
  }

  global.TrustShieldPi = {
    init: init,
    signIn: signIn,
    signOut: signOut,
    pay: pay,
    state: state,
    inPiBrowser: inPiBrowser
  };
})(window);
