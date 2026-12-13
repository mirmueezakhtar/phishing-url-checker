# Phishing URL Checker

[![tests](https://github.com/mirmueezakhtar/phishing-url-checker/actions/workflows/tests.yml/badge.svg)](https://github.com/mirmueezakhtar/phishing-url-checker/actions/workflows/tests.yml)

A small Chrome / Edge extension (Manifest V3, plain JavaScript) that warns you when the site you opened is pretending to be another one: `hbl-verify-pk.com`, `paypa1.com`, `jazzcash.com.pk.secure-login.xyz`, or `аpple.com` written with a Cyrillic "а". It knows the real domains of Pakistani banks, wallets and government sites as well as the big global ones.

Everything runs inside your browser. The extension makes no network requests and has no server.

![Warning bar on a fake HBL page](docs/warning.png)

## Why I made it

Most phishing that reaches people here arrives as an SMS or WhatsApp link to a fake bank, JazzCash/Easypaisa, BISP or "parcel customs" page. Browser safe-browsing lists catch these eventually, but new domains are registered every day and they're often live for hours before they get listed. The tricks themselves don't change though: brand name plus an extra word, a cheap `.xyz`/`.online` domain, the real domain used as a subdomain, look-alike letters. Those can be checked on the spot, without any list.

This is the browser side. If you want to score URLs from Python or a server, see [phishing-url-detector](https://github.com/mirmueezakhtar/phishing-url-detector).

## Install (load unpacked)

1. Download this repo (Code > Download ZIP) and unzip it, or download `extension-zip` from the latest [Actions run](https://github.com/mirmueezakhtar/phishing-url-checker/actions).
2. Open `chrome://extensions` (or `edge://extensions`).
3. Turn on **Developer mode** (top right).
4. Click **Load unpacked** and pick the `extension` folder.
5. Pin the shield icon if you like.

To make the zip yourself: `npm run build` writes `dist/phishing-url-checker-1.0.0.zip`.

## What it does

- **Warning bar** on pages scored as likely phishing, with the reasons and two buttons: go back, or hide the warning for this visit.
- **Badge** on the toolbar icon: red `!` for likely phishing, orange `?` for suspicious.
- **Popup** with the score, the reasons and the real domain it decoded.
- **Trusted sites**: if it warns on a site you know is fine (your company's `hbl-careers` portal, say), trust it from the popup. The list syncs through your browser account.

## What it checks

| Signal | Example | Points |
|---|---|---|
| Look-alike of a brand after undoing digit swaps and homoglyphs | `faceb00k.com`, `paypa1.com`, `аpple.com` | 60 |
| Brand misspelled by 1-2 letters | `easypalsa.com.pk` | 55 |
| Brand inside the name, on someone else's domain | `meezanbank-online.com` | 45 (+15 with a hyphenated extra word) |
| Raw public IP instead of a name | `http://45.33.12.9/login` | 45 |
| Brand used as a subdomain | `jazzcash.com.pk.secure-login.xyz` | 40 |
| Punycode (`xn--`) name | `xn--pple-43d.com` | 25 |
| `@` in the address | `https://hbl.com@evil.example` | 25 |
| Cheap throwaway TLD | `.xyz .top .online .site .click .icu` ... | 15 |
| Lure words with a brand or cheap TLD | `login`, `verify`, `bonus`, `claim`, `kyc` | 10 |
| 3+ subdomain levels, 2+ hyphens, random-looking name, no HTTPS on a login page | | 5-10 each |

60 or more is **likely phishing** (warning bar), 30-59 is **be careful** (badge only). Official domains of the 45 listed brands (like `hbl.com`, `jazzcash.com.pk`, `bisp.gov.pk`, `google.com`), private IPs and non-web pages always score 0.

Real output from `node -e` on the scoring module:

```
  0 safe    https://www.hbl.com/
 80 danger  https://hbl-verify-pk.com/login
 70 danger  https://paypa1.com/signin
 75 danger  https://jazzcash.com.pk.secure-login.xyz/
 85 danger  https://xn--pple-43d.com/
 60 danger  https://meezanbank-online.com
 45 warning http://45.33.12.9/login
 10 safe    https://bit.ly/abc
  0 safe    https://stackoverflow.com
```

## How it works

- `extension/score.js` holds all the logic and no browser APIs. It splits the host into subdomain / name / public suffix (with the common two-part suffixes like `com.pk`, `gov.pk`, `co.uk`), decodes punycode with a small RFC 3492 decoder, maps look-alike characters (Cyrillic `а`, Greek `ο`, `0`→`o`, `1`→`l`, `rn`→`m`) to a "skeleton", then compares that with the brand list using exact match, containment and Levenshtein distance.
- `content.js` runs at `document_start` on every page, asks the background worker for the score, and if it's high, adds the warning bar inside a closed shadow root so the page's own CSS can't hide or restyle it.
- `background.js` (a module service worker) scores the URL, sets the badge for that tab and manages the trusted list in `chrome.storage.sync`.
- Permissions are only `storage` and `activeTab` (plus the content script on http/https pages, which is what lets it check every page).

## Compared to other protection

- **Google Safe Browsing / Microsoft SmartScreen** block known bad URLs from a huge shared list. They are better at confirmed phishing, but a brand-new domain isn't on the list yet. This extension doesn't need a list, so it can warn on the first visit. Keep both on.
- **Netcraft and similar extensions** combine lists with reputation data and send the URLs you visit to their servers. This one keeps everything local, at the cost of only knowing what the URL itself shows.

## Limitations

- It only looks at the address, not the page content. A phishing page on a hacked, normal-looking domain won't be caught.
- The brand list is fixed (45 brands, mostly Pakistani banks/wallets/government plus big global ones). Other brands only get the generic checks. Adding one is a line in `score.js`.
- The public suffix handling covers common cases, not the full Public Suffix List.
- A legit site that happens to contain a brand name (like a brand's own separate marketing domain) can get a warning; use "Trust this site".

## Project layout

```
extension/
  manifest.json   MV3 manifest
  score.js        URL scoring (also used by the tests)
  background.js   badge, trusted list
  content.js      warning bar
  popup.html/js/css
  icons/
scripts/build.mjs zip for the stores (own zip writer, no packages)
tests/            node --test
```

## Tests

```bash
npm test     # Node 22, no packages
```

10 tests: official domains and normal sites stay safe, typosquats and digit swaps, brand + extra word, brand in a subdomain, punycode decoding (`xn--pple-43d` → `аpple`, `xn--mnchen-3ya` → `münchen`), public vs private IPs, `@` and shorteners, the trusted list, the helper functions and the zip writer. I also loaded the extension in Chromium and checked the warning bar on a fake `hbl-verify` host (the screenshot above).

## Things I want to add

- Firefox build (MV3 with `browser.*`)
- Check links on hover inside WhatsApp Web and Gmail before you click
- Optional download of a public phishing feed for an exact-match list
- Urdu text for the warning

## License

MIT
