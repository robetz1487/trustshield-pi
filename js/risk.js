/*
 * TrustShield risk engine — deterministic, offline, no network calls.
 * Shared by the browser UI and the Node unit tests (UMD-style export).
 *
 * analyzeRisk(input) -> {
 *   score: 0..100, level: 'safe' | 'caution' | 'high',
 *   reasons: [{ code, points }],        // codes are translated by i18n.js
 *   containsPassphrasePattern: boolean  // caller must warn + never store/send
 * }
 * The score is a risk indicator, not a verdict.
 */
(function (global) {
  'use strict';

  var OFFICIAL_DOMAINS = ['minepi.com', 'pinet.com'];
  var SHORTENERS = ['bit.ly', 'tinyurl.com', 't.co', 'goo.gl', 's.id', 'rb.gy',
    'cutt.ly', 'is.gd', 'shorturl.at', 'rebrand.ly', 'ow.ly', 'buff.ly'];

  function levenshtein(a, b) {
    var m = a.length, n = b.length, i, j;
    if (!m) return n;
    if (!n) return m;
    var prev = [], cur = [];
    for (j = 0; j <= n; j++) prev[j] = j;
    for (i = 1; i <= m; i++) {
      cur[0] = i;
      for (j = 1; j <= n; j++) {
        cur[j] = Math.min(
          prev[j] + 1,
          cur[j - 1] + 1,
          prev[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1)
        );
      }
      var tmp = prev; prev = cur; cur = tmp;
    }
    return prev[n];
  }

  // A wallet passphrase is 24 (sometimes 12) lowercase words and nothing else.
  function containsPassphrasePattern(text) {
    if (!text) return false;
    var words = String(text).trim().toLowerCase().split(/\s+/).filter(Boolean);
    if (words.length !== 12 && words.length !== 24) return false;
    return words.every(function (w) { return /^[a-z]{3,10}$/.test(w); });
  }

  function extractHosts(text) {
    var hosts = [];
    var re = /(?:https?:\/\/)?((?:[a-z0-9-]+\.)+[a-z]{2,})(?::\d+)?(?:\/[^\s]*)?/gi;
    var match;
    while ((match = re.exec(text)) !== null) {
      hosts.push(match[1].toLowerCase().replace(/\.$/, ''));
    }
    // Bare IP-address URLs, e.g. http://185.220.1.4/login
    var ipRe = /https?:\/\/(\d{1,3}(?:\.\d{1,3}){3})(?::\d+)?/gi;
    while ((match = ipRe.exec(text)) !== null) hosts.push(match[1]);
    return hosts;
  }

  function isOfficial(host) {
    return OFFICIAL_DOMAINS.some(function (d) {
      return host === d || host.endsWith('.' + d);
    });
  }

  function analyzeHost(host, add) {
    if (/^\d{1,3}(\.\d{1,3}){3}$/.test(host)) { add('ip_url', 35); return; }
    if (isOfficial(host)) { add('official_domain', 0); return; }
    if (host.indexOf('xn--') !== -1) add('punycode', 40);
    if (SHORTENERS.indexOf(host) !== -1) { add('shortener', 25); return; }

    // Deceptive subdomain: minepi.com.evil.example — official name is only a label.
    var labels = host.split('.');
    for (var i = 0; i < OFFICIAL_DOMAINS.length; i++) {
      var officialLabels = OFFICIAL_DOMAINS[i].split('.');
      for (var j = 0; j + officialLabels.length < labels.length; j++) {
        if (labels[j] === officialLabels[0] && labels[j + 1] === officialLabels[1]) {
          add('deceptive_subdomain', 60);
          return;
        }
      }
    }
    // Lookalike: contains the brand name but is not the official domain,
    // e.g. minepi-verify.com, minepii.com, pinet-login.net
    var squashed = host.replace(/[^a-z]/g, '');
    if (squashed.indexOf('minepi') !== -1 || squashed.indexOf('pinet') !== -1) {
      add('lookalike_domain', 55);
      return;
    }
    // Typosquat: registrable label within edit distance 1-2 of minepi/pinet.
    var mainLabel = labels.length >= 2 ? labels[labels.length - 2] : labels[0];
    var clean = mainLabel.replace(/[^a-z]/g, '');
    if (clean.length >= 4 &&
        (levenshtein(clean, 'minepi') <= 2 || levenshtein(clean, 'pinet') <= 2)) {
      add('typosquat_domain', 50);
    }
  }

  function analyzeRisk(rawInput) {
    var input = String(rawInput == null ? '' : rawInput);
    var text = input.toLowerCase();
    var reasons = [];
    var seen = {};
    function add(code, points) {
      if (seen[code]) return;
      seen[code] = true;
      reasons.push({ code: code, points: points });
    }

    var passphrasePattern = containsPassphrasePattern(input);
    if (passphrasePattern) add('passphrase_pattern', 100);

    // --- Requests for secrets (the #1 Pi scam pattern) ---
    if (/(passphrase|pass phrase|seed phrase|mnemonic|recovery phrase|24[\s-]?word|kata sandi dompet|frasa (pemulihan|rahasia)|24 kata)/.test(text)) {
      add('asks_passphrase', 45);
    }
    if (/(private key|kunci privat|secret key)/.test(text)) add('asks_private_key', 50);
    if (/\b(otp|one[\s-]?time (code|password)|verification code|kode (otp|verifikasi))\b/.test(text) &&
        /(send|share|give|enter|kirim|berikan|masukkan|input)/.test(text)) {
      add('asks_otp', 40);
    }

    // --- Unrealistic price promises ---
    if (/(314[.,\s]?159|gcv|global consensus value)/.test(text)) add('price_promise', 35);
    if (/1\s*pi\s*=\s*\$|pi\s*(is\s*)?(worth|price[sd]? at|valued at)\s*\$|harga pi (adalah|sudah|sebesar)\s*\$/.test(text)) {
      add('price_promise', 35);
    }
    if (/(guaranteed|pasti untung|dijamin (untung|cair)|100%\s*(profit|untung))/.test(text)) {
      add('guaranteed_profit', 25);
    }

    // --- Classic lure words ---
    var lures = [
      [/\b(unlock|unlocked|unlocking)\b[^.]{0,40}\b(pi|wallet|balance|mainnet)\b|buka kunci (dompet|saldo)/, 'lure_unlock'],
      [/\b(migrat\w+|migrasi)\b/, 'lure_migration'],
      [/\b2fa\b|two[\s-]?factor/, 'lure_2fa'],
      [/\b(giveaway|free pi|pi gratis|airdrop)\b/, 'lure_giveaway'],
      [/\b(double|doubling|2x|lipat ganda|gandakan)\b[^.]{0,30}\b(pi|your|coin|saldo)\b/, 'lure_double'],
      [/\b(claim|klaim)\b[^.]{0,30}\b(reward|bonus|pi|hadiah)\b/, 'lure_claim']
    ];
    var lurePoints = 0;
    lures.forEach(function (pair) {
      if (pair[0].test(text) && lurePoints < 45) {
        add(pair[1], 15);
        lurePoints += 15;
      }
    });

    // --- Pay-first / deposit traps ---
    if (/(send|transfer|pay|deposit|kirim|bayar|setor)[^.]{0,40}\b(pi|fee|biaya)\b[^.]{0,40}\b(first|before|to (unlock|claim|receive|activate)|dulu|sebelum|untuk)\b/.test(text) ||
        /(activation fee|biaya aktivasi|gas fee.*(send|kirim))/.test(text)) {
      add('pay_first', 35);
    }

    // --- Urgency pressure ---
    if (/(act now|hurry|limited (time|slots)|expires? (today|soon|in)|only \d+ (left|slots)|segera|terbatas|jangan sampai|hari ini saja)/.test(text)) {
      add('urgency', 12);
    }

    // --- Impersonated official support ---
    if (/(pi[\s_-]?(network[\s_-]?)?(support|admin|official|team|helpdesk)|official[\s_-]?pi|support[\s_-]?pi|admin[\s_-]?pi|tim resmi pi)/.test(text)) {
      add('fake_support', 40);
    }

    // --- Domains found in the text ---
    extractHosts(text).forEach(function (host) { analyzeHost(host, add); });

    var score = reasons.reduce(function (sum, r) { return sum + r.points; }, 0);
    // An official domain with no other red flags stays clearly Safe.
    score = Math.max(0, Math.min(100, score));
    var level = score >= 60 ? 'high' : (score >= 25 ? 'caution' : 'safe');

    // Most serious reasons first.
    reasons.sort(function (a, b) { return b.points - a.points; });
    return {
      score: score,
      level: level,
      reasons: reasons,
      containsPassphrasePattern: passphrasePattern
    };
  }

  var api = {
    analyzeRisk: analyzeRisk,
    containsPassphrasePattern: containsPassphrasePattern,
    _levenshtein: levenshtein,
    _extractHosts: extractHosts
  };

  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  global.TrustShieldRisk = api;
})(typeof window !== 'undefined' ? window : globalThis);
