import { test } from 'node:test';
import assert from 'node:assert/strict';
import { scoreUrl, skeleton, levenshtein, decodePunycode, splitHost, BRANDS } from '../extension/score.js';
import { zip, crc32 } from '../scripts/build.mjs';

const level = (u, o) => scoreUrl(u, o).level;

test('official domains and normal sites are safe', () => {
  for (const u of ['https://www.hbl.com/', 'https://www.jazzcash.com.pk/', 'https://mail.google.com/', 'https://amazon.co.uk/',
    'https://dawn.com/news', 'https://stackoverflow.com/q/1', 'https://www.bbc.co.uk/', 'https://pafiast.edu.pk/']) {
    assert.equal(level(u), 'safe', u);
  }
});

test('typosquats and digit swaps of brands are danger', () => {
  assert.equal(level('https://paypa1.com/signin'), 'danger');
  assert.equal(level('https://faceb00k.com/'), 'danger');
  assert.equal(level('https://easypalsa.com.pk/'), 'warning');
});

test('brand plus extra words on another domain is danger', () => {
  assert.equal(level('https://hbl-verify-pk.com/login'), 'danger');
  assert.equal(level('https://meezanbank-online.com'), 'danger');
  assert.equal(level('https://easypaisa-bonus.online/claim'), 'danger');
});

test('brand hidden in a subdomain', () => {
  const r = scoreUrl('https://jazzcash.com.pk.secure-login.xyz/');
  assert.equal(r.level, 'danger');
  assert.equal(r.registrable, 'secure-login.xyz');
  assert.match(r.reasons.map((x) => x.text).join(' '), /subdomain/);
});

test('punycode homoglyph domains are decoded and flagged', () => {
  assert.equal(decodePunycode('xn--pple-43d'), 'аpple');
  const r = scoreUrl('https://xn--pple-43d.com/');
  assert.equal(r.level, 'danger');
  assert.equal(r.shown, 'аpple.com');
  assert.equal(decodePunycode('xn--mnchen-3ya'), 'münchen');
});

test('ip addresses: public flagged, private fine', () => {
  assert.equal(level('http://45.33.12.9/login'), 'warning');
  assert.equal(level('http://192.168.1.1/'), 'safe');
  assert.equal(level('http://10.0.0.5:8080/'), 'safe');
});

test('at sign, shorteners, non-web schemes', () => {
  assert.ok(scoreUrl('https://hbl.com@evil.example/').score >= 25);
  assert.equal(scoreUrl('https://bit.ly/abc').score, 10);
  assert.equal(level('chrome://settings'), 'safe');
  assert.equal(level('not a url'), 'unknown');
});

test('allow list wins', () => {
  assert.equal(level('https://hbl-careers.com/', { allowlist: ['hbl-careers.com'] }), 'safe');
});

test('helpers: skeleton, levenshtein, public suffixes', () => {
  assert.equal(skeleton('PayPa1'), 'paypal');
  assert.equal(skeleton('rnicrosoft'), 'microsoft');
  assert.equal(levenshtein('kitten', 'sitting'), 3);
  assert.deepEqual(splitHost('login.bank.com.pk'), { registrable: 'bank.com.pk', sld: 'bank', sub: ['login'], tld: 'pk' });
  assert.ok(Object.keys(BRANDS).length >= 40);
});

test('zip writer makes a valid archive', () => {
  assert.equal(crc32(Buffer.from('hello')), 0x3610a686);
  const z = zip([{ name: 'a.txt', data: Buffer.from('hi') }]);
  assert.equal(z.readUInt32LE(0), 0x04034b50);
  assert.equal(z.readUInt32LE(z.length - 22), 0x06054b50);
});
