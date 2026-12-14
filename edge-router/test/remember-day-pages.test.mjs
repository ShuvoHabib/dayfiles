import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import { handleRequest } from '../src/index.mjs';

test('Remember the Day iOS product/support/privacy pages serve exact canonical HTML with safe methods and headers', async () => {
  const env = { ROUTER_MODE: 'production' };
  const base = '/app/remember-the-day/ios/';
  for (const suffix of ['', 'privacy-policy/', 'support/']) {
    const path = base + suffix;
    const response = await handleRequest(new Request(`https://dayfiles.com${path}`), env);
    assert.equal(response.status, 200);
    assert.equal(await response.text(), readFileSync(new URL(`../../public${path}index.html`, import.meta.url), 'utf8'));
    assert.match(response.headers.get('content-security-policy'), /default-src 'none'/);
    const head = await handleRequest(new Request(`https://dayfiles.com${path}`, { method: 'HEAD' }), env);
    assert.equal(head.status, 200);
    assert.equal(await head.text(), '');
    const post = await handleRequest(new Request(`https://dayfiles.com${path}`, { method: 'POST' }), env);
    assert.equal(post.status, 405);
    const redirect = await handleRequest(new Request(`https://dayfiles.com${path.slice(0, -1)}`), env);
    assert.equal(redirect.status, 301);
    assert.equal(redirect.headers.get('location'), `https://dayfiles.com${path}`);
  }
  assert.equal((await handleRequest(new Request(`https://dayfiles.com${base}unknown/`), env)).status, 404);
});


test('Remember the Day privacy discloses optional TikTok consent and excludes Google data', async () => {
  const response = await handleRequest(new Request('https://dayfiles.com/app/remember-the-day/ios/privacy-policy/'), { ROUTER_MODE: 'production' });
  const html = await response.text();
  for (const text of ['Effective 15 December 2026', 'Optional TikTok ad measurement', 'App Tracking Transparency', 'explicit off choice is preserved', 'Google user data and data derived from it are never sent to TikTok']) assert.ok(html.includes(text), text);
  assert.ok(!html.includes('or track you across other companies'));
});

test('iOS policy distinguishes both Qonversion defaults, the legacy switch and StoreKit observation', async () => {
  const response = await handleRequest(new Request('https://dayfiles.com/app/remember-the-day/ios/privacy-policy/'), { ROUTER_MODE: 'production' });
  const html = await response.text();
  for (const text of ['both settings below start on unless you previously opted out', 'Apple AdServices attribution token', 'Report purchases to Qonversion', 'turn off both settings', 'earlier versions with Qonversion', 'Firebase usage analytics choice is separate']) {
    assert.ok(html.includes(text), text);
  }
  assert.ok(!html.includes('stops Firebase Analytics and new purchase reports'));
});
