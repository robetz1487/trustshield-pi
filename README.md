# TrustShield for Pi

**Check before you trust. Report scams. Get rewarded in Pi.**

A trust and anti-scam layer for the Pi ecosystem, built for the Pi Next
hackathon (Judges' Pick track).

> TrustShield for Pi is an independent community tool, not an official Pi
> Network service. Risk scores are indicators, not verdicts, and every
> listed party has a right of reply / appeal.

## The problem

Pi's growth attracts scams that target Pioneers: fake "unlock your Pi"
sites, passphrase phishing, lookalike domains (`minepi-verify.com`),
impersonated support accounts, and "1 Pi = $314,159" price lures. New
users often cannot tell a real app or merchant from a trap, and there is
no simple, Pi-native place to check, report, and be rewarded for warning
others.

## The solution

TrustShield gives every Pioneer a 10-second safety check and turns the
community into a sensor network:

1. **Check** — paste a link, message, or username and get a 0–100 risk
   score (Safe / Caution / High Risk) with plain-language reasons. The
   deterministic risk engine runs **on-device**; pasted text is never sent
   or stored. It detects passphrase/seed/OTP requests, unrealistic price
   promises (314159, "1 Pi = $…"), unlock/migration/2FA/giveaway/double
   lures, pay-first traps, urgency pressure, fake-support usernames, and
   domain attacks (typosquats via edit distance, deceptive subdomains like
   `minepi.com.evil.example`, punycode `xn--`, URL shorteners, raw-IP
   links). If the input itself looks like a 24-word passphrase, the app
   warns loudly, clears it, and stores nothing.
2. **Directory** — apps, merchants, and communities with a status
   (Verified by TrustShield / Community reports / High risk / Not checked),
   a safety score, search, and filters. Seed entries are clearly labelled
   **"Demo seed data"** — we never claim audits we have not done.
3. **Report** — structured scam/bug reports with validation and passphrase
   blocking, saved through the backend (local-storage fallback offline).
   Report status is visible in Profile.
4. **Bounties** — a security bounty board plus paid services in Pi:
   verification badge (1 Pi), security review (5 Pi), and bounty-pool
   funding (any amount ≥ 1 Pi).
5. **Profile** — Pi username, reputation points, badges, my reports, and a
   "Real or Scam?" quiz that teaches the five most common traps.

The UI is bilingual (English default for judges, full Indonesian toggle)
and mobile-first with a bottom tab bar, designed for Pi Browser. The
landing page never blocks on authentication (PiNet-friendly); sign-in is
an explicit "Sign in with Pi" button. Outside Pi Browser the app runs in a
clearly labelled demo mode where everything except sign-in/payment works.

## How Pi is integrated

- **SDK**: official `https://sdk.minepi.com/pi-sdk.js`,
  `Pi.init({ version: '2.0' })` in production; `sandbox: true` only via
  `?sandbox=1` for Testnet testing.
- **Authentication**: Pi Authentication only —
  `Pi.authenticate(['username', 'payments'], onIncompletePaymentFound)`.
  The access token is verified server-side against
  `GET https://api.minepi.com/v2/me` before the username is trusted.
  Incomplete payments are completed through the backend on sign-in.
- **Payments (user-to-app)**: `Pi.createPayment(...)` with server-catalog
  prices. The frontend forwards `paymentId` to the backend, which
  re-fetches the payment from Pi, validates the amount against the server
  price catalog (badge 1 Pi, review 5 Pi, funding ≥ 1 Pi), then calls
  `POST /v2/payments/{id}/approve` and `POST /v2/payments/{id}/complete`
  with the Server API Key (`Authorization: Key …`) read only from the
  `PI_API_KEY` environment variable. Approve/complete are idempotent
  because Pi retries callbacks. The purchased feature is granted only
  after completion succeeds.
- **Rules respected**: Pi-only login, Pi-only transactions, minimal
  personal data, no external redirects, trademark-safe name
  ("TrustShield for Pi", never "Pi TrustShield") and a teal/navy identity
  that does not imitate Pi's brand colors or logo.

## Architecture

```
index.html + css/ + js/     Vanilla HTML/CSS/JS, no build step, no CDN
                            except the official Pi SDK.
  js/risk.js                Deterministic risk engine (browser + Node tests)
  js/pi.js                  Pi SDK wrapper (auth, payments, demo/mock modes)
  js/i18n.js                EN/ID strings
  js/data.js                Labelled demo seed data (directory, bounties, quiz)
api/                        Vercel serverless functions
  me.js                     Verify Pi access token
  products.js               Public price catalog
  reports.js                Create/list reports
  payments/approve.js       Validate amount + approve U2A payment
  payments/complete.js      Complete U2A payment
lib/core.js                 Shared backend logic (serverless + local server)
server.js                   Zero-dependency local server (static + same API)
test/risk.test.js           Node unit tests (no dependencies)
```

## Run locally

```bash
npm start          # http://localhost:3000  (demo mode outside Pi Browser)
npm test           # unit tests for the risk engine + price validation
```

Local extras:

- `http://localhost:3000/?mock=1` — clearly labelled mock Pi SDK for
  testing sign-in/payment flows without Pi Browser. Never active without
  the explicit query parameter.
- `?sandbox=1` — Pi Testnet sandbox mode (also requires authorizing the
  sandbox URL in the Pi app; see DEPLOY.md).
- `PI_API_KEY=… npm start` — enable real payment approval locally. Without
  it, approve/complete fail safe with HTTP 503 instead of crashing.

## Deploy (summary)

Host on Vercel (static frontend + serverless functions + env vars), set
`PI_API_KEY`, use an HTTPS domain that does not start with "pi", replace
`validation-key.txt` with the real key from the Pi Developer Console, and
verify. Full step-by-step instructions (Indonesian) are in
[DEPLOY.md](DEPLOY.md); the demo video script is in
[VIDEO_SCRIPT.md](VIDEO_SCRIPT.md) and submission copy in
[SUBMISSION.md](SUBMISSION.md).

## Honest limitations

- **Not yet tested in a real Pi Browser.** Auth/payment code follows the
  official Pi documentation and is unit/local tested with a labelled mock,
  but the first real Testnet → Mainnet run still has to happen on a device
  (checklist in DEPLOY.md).
- **Directory and bounty entries are demo seed data**, labelled in the UI.
  Real listings require the actual review/report process.
- **Bounty rewards (app-to-user payouts) are not live yet.** They require
  an approved app wallet / Incoming Multisig Wallet; until then the board
  is a labelled demo and no payout is promised. User-to-app payments
  (badge, review, funding) are implemented end to end.
- **Report storage** is a JSON file for development. Serverless
  filesystems are ephemeral, so production should move reports and payment
  entitlements to Vercel KV/Postgres (noted in DEPLOY.md) — we do not
  pretend the file store is durable.
- The risk engine is heuristic and deterministic; it can miss novel scams
  and can flag legitimate messages. Scores are guidance, not verdicts,
  and listed parties can appeal.

## License

MIT — see [LICENSE](LICENSE).
