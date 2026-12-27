import test from 'node:test';
import assert from 'node:assert/strict';

import {
  API_ENDPOINTS,
  apiRequest,
  clearApiClientCache,
  setAuthToken,
  setRuntimeBackendConfig,
} from '../src/services/apiClient.js';

test('1. concurrent identical GET calls coalesce into 1 fetch and return independent deep clones', async () => {
  const originalFetch = globalThis.fetch;
  setRuntimeBackendConfig({ enabled: true });
  setAuthToken('tok-coalesce');
  clearApiClientCache();

  let fetchCount = 0;
  globalThis.fetch = async () => {
    fetchCount += 1;
    await new Promise((resolve) => setTimeout(resolve, 20));
    return new Response(
      JSON.stringify({ systems: [{ key: 'b_ayurveda' }, { key: 'a_allopathy' }] }),
      { status: 200, headers: { 'Content-Type': 'application/json', ETag: 'W/"coal-1"' } }
    );
  };

  try {
    const [callerA, callerB] = await Promise.all([
      apiRequest(API_ENDPOINTS.MEDICAL_SYSTEMS),
      apiRequest(API_ENDPOINTS.MEDICAL_SYSTEMS),
    ]);
    assert.equal(fetchCount, 1);

    // In-place sort & mutation in caller A must NOT affect caller B
    callerA.systems.sort((x, y) => x.key.localeCompare(y.key));
    callerA.systems[0].key = 'mutated';
    assert.equal(callerB.systems[0].key, 'b_ayurveda');
    assert.equal(callerB.systems[1].key, 'a_allopathy');
  } finally {
    globalThis.fetch = originalFetch;
    clearApiClientCache();
    setAuthToken(null);
    setRuntimeBackendConfig({ enabled: false });
  }
});

test('2. public catalog TTL cache, stale If-None-Match 304 revalidation, and immutable clones on every read', async () => {
  const originalFetch = globalThis.fetch;
  const originalNow = Date.now;
  let nowMs = 2_000_000;
  Date.now = () => nowMs;

  setRuntimeBackendConfig({ enabled: true });
  clearApiClientCache();

  const calls = [];
  globalThis.fetch = async (_url, init = {}) => {
    calls.push(init.headers || {});
    if (init.headers?.['If-None-Match'] === 'W/"cat-v1"') {
      return new Response(null, { status: 304, headers: { ETag: 'W/"cat-v1"' } });
    }
    return new Response(
      JSON.stringify({ domains: [{ id: 'cardiology' }, { id: 'neurology' }] }),
      { status: 200, headers: { 'Content-Type': 'application/json', ETag: 'W/"cat-v1"' } }
    );
  };

  try {
    const first = await apiRequest(API_ENDPOINTS.TAXONOMY_DOMAINS);
    first.domains.reverse();
    assert.equal(calls.length, 1);

    // Fresh TTL hit (0 extra network calls) returns unmutated clone
    const hit = await apiRequest(API_ENDPOINTS.TAXONOMY_DOMAINS);
    assert.equal(calls.length, 1);
    assert.deepEqual(hit.domains, [{ id: 'cardiology' }, { id: 'neurology' }]);
    hit.domains.push({ id: 'corrupted' });

    // Expired TTL triggers If-None-Match -> 304 and still returns unmutated clone
    nowMs += 61_000;
    const revalidated = await apiRequest(API_ENDPOINTS.TAXONOMY_DOMAINS);
    assert.equal(calls.length, 2);
    assert.equal(calls[1]['If-None-Match'], 'W/"cat-v1"');
    assert.deepEqual(revalidated.domains, [{ id: 'cardiology' }, { id: 'neurology' }]);
  } finally {
    Date.now = originalNow;
    globalThis.fetch = originalFetch;
    clearApiClientCache();
    setRuntimeBackendConfig({ enabled: false });
  }
});

test('3. PHI routes never store entries in publicCatalogCache across settled requests', async () => {
  const originalFetch = globalThis.fetch;
  setRuntimeBackendConfig({ enabled: true });
  setAuthToken('tok-phi');
  clearApiClientCache();

  const seenUrls = [];
  globalThis.fetch = async (url, init = {}) => {
    seenUrls.push({ url, inm: init.headers?.['If-None-Match'] });
    return new Response(JSON.stringify({ ok: true }), {
      status: 200,
      headers: {
        'Content-Type': 'application/json',
        ETag: 'W/"should-be-ignored"',
        'Cache-Control': 'no-store',
      },
    });
  };

  try {
    await apiRequest(API_ENDPOINTS.APPOINTMENTS);
    await apiRequest(API_ENDPOINTS.APPOINTMENTS);
    await apiRequest(API_ENDPOINTS.PROFILE);
    await apiRequest(API_ENDPOINTS.PROFILE);
    assert.equal(seenUrls.length, 4);
    assert.ok(seenUrls.every((c) => c.inm === undefined));
  } finally {
    globalThis.fetch = originalFetch;
    clearApiClientCache();
    setAuthToken(null);
    setRuntimeBackendConfig({ enabled: false });
  }
});

test('4. setAuthToken(null) clears all cached public catalog entries', async () => {
  const originalFetch = globalThis.fetch;
  setRuntimeBackendConfig({ enabled: true });
  setAuthToken('tok-session');
  clearApiClientCache();

  let version = 1;
  let fetchCount = 0;
  globalThis.fetch = async () => {
    fetchCount += 1;
    return new Response(JSON.stringify({ version }), {
      status: 200,
      headers: { 'Content-Type': 'application/json', ETag: `W/"v${version}"` },
    });
  };

  try {
    const first = await apiRequest(API_ENDPOINTS.SERVICES_CATEGORIES);
    assert.equal(first.version, 1);
    assert.equal(fetchCount, 1);

    version = 2;
    setAuthToken(null);

    const afterClear = await apiRequest(API_ENDPOINTS.SERVICES_CATEGORIES);
    assert.equal(afterClear.version, 2);
    assert.equal(fetchCount, 2);
  } finally {
    globalThis.fetch = originalFetch;
    clearApiClientCache();
    setAuthToken(null);
    setRuntimeBackendConfig({ enabled: false });
  }
});
