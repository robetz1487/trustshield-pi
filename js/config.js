/*
 * TrustShield for Pi — client configuration.
 *
 * Sandbox (Pi Testnet) mode:
 *   - Default is production: sandbox = false.
 *   - For testing, open the app with ?sandbox=1 in the URL, OR set
 *     SANDBOX_DEFAULT below to true in a test deployment.
 *   - Sandbox also requires authorizing the sandbox URL in the Pi app
 *     (Pi Browser / Developer Console). See DEPLOY.md.
 *
 * Mock mode (?mock=1): a clearly-labelled fake Pi SDK for LOCAL testing
 * only. It never activates without the explicit ?mock=1 query parameter,
 * and the UI shows a "Demo mode" banner whenever it is active.
 *
 * No secrets belong in this file. The Pi Server API Key lives only in the
 * server environment variable PI_API_KEY.
 */
(function (global) {
  'use strict';
  var params = new URLSearchParams(global.location ? global.location.search : '');
  global.TrustShieldConfig = {
    SANDBOX_DEFAULT: false,
    sandbox: params.get('sandbox') === '1' ? true : false,
    mock: params.get('mock') === '1',
    apiBase: '' // same origin: /api/...
  };
})(window);
