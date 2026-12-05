---
id: 0335
title: Enforce "our own origin only" in the browser with a Content-Security-Policy header
status: proposed
priority: P2
size: M
lens: tech-health
created: 2026-12-05
pr:
---

## Blocked: needs the operator (Builder, 2026-12-05)
The owner-approved Marquee loader (AGENTS.md § Invariants 3, the one exception) fetches
`https://pagead2.googlesyndication.com` from `mutaafaziz.com/ads/v1/ads.js`, and Google ads
then load scripts and frames from more Google hosts. The "no host other than our own origin"
policy below would silently block the title / postrace / bonus ads in production. The e2e
suite stubs the loader, so CI would stay green while ad income stops. Before this is ready again
the operator must choose one: (a) list the Google ad hosts in `script-src` / `frame-src` /
`img-src` / `connect-src` (Google's AdSense CSP guidance), (b) ship CSP only on `pad.html` and
`guide/` (no ads there), or (c) accept that a CSP ends the Marquee ads. Also, index.html has two
inline scripts and an inline `onclick` in the boot-failure note (0312), which has to work when
nothing under `assets/` loaded, so moving them into a module defeats it. They need a hash
(`'sha256-…'`) or a same-origin classic script under `public/`.

## Why
Invariant 3 says the game talks to our own origin only (no trackers, no third-party
hosts). Today that is enforced only by review and a grep test. `grep -ri
"content-security-policy" src index.html pad.html` finds nothing, and `dist/_headers`
(generated in `vite.config.js`) sets only `Cache-Control`. A CSP makes the invariant
true at runtime: a dependency update, a pasted snippet or an injected string in a share
code / deep link cannot reach a new host or run inline script. Reference: MDN, "Content
Security Policy (CSP)" https://developer.mozilla.org/en-US/docs/Web/HTTP/CSP and
"Referrer-Policy" https://developer.mozilla.org/en-US/docs/Web/HTTP/Headers/Referrer-Policy.

## What
Extend the `HEADERS` in `vite.config.js` so `/outatime/`, `index.html`, `pad.html`, the
guide page get `Content-Security-Policy` and `Referrer-Policy: no-referrer`. Start from
`default-src 'self'; script-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self'
data: blob:; media-src 'self' data: blob:; font-src 'self'; worker-src 'self' blob:;
connect-src 'self' wss://mutaafaziz.com; frame-src 'self'; object-src 'none'; base-uri
'self'; form-action 'self'` and loosen only what the e2e suite proves is needed (the Marquee
ad loader lives on the same origin under `/ads/`; WebRTC for TV mode needs no host entry).
Do NOT edit `.github/workflows/`, `src/worker/` or `wrangler.jsonc`. If an inline script in
`index.html` is needed, move it to a module instead of allowing `'unsafe-inline'` for scripts.

## Acceptance criteria
- [ ] Built `dist/_headers` contains a `Content-Security-Policy` with no host other than our own origin, and `Referrer-Policy: no-referrer`, for every HTML entry
- [ ] A unit test parses `HEADERS` and fails if the CSP names any `http(s)://` / `ws(s)://` host that is not the allowed set, or allows `script-src` `'unsafe-inline'`/`'unsafe-eval'`
- [ ] Title, a full race, EVENTS, RACE FRIENDS (live.spec), TV pad pairing and the guide page produce zero console errors, so zero CSP violations (a `securitypolicyviolation` listener in the smoke test fails the run)
- [ ] The service worker, offline reload and the Marquee slots still work (existing specs green)
- [ ] `docs/` notes the policy in `AGENTS.md` § Invariants 3 (one line)

## Test plan
New `tests/unit/csp-headers.test.js`; add the `securitypolicyviolation` listener to the
smoke spec's console collector. Note `vite preview` does not serve `_headers`, so also
inject the policy as a `<meta http-equiv>` during the e2e run, or assert the built file and
run a Playwright pass through `wrangler dev` if available; state which in the PR.

## Out of scope
Frame-ancestors (meta CSP ignores it), reporting endpoints (they need a server), changing
how ads load.
