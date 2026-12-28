import test from 'node:test';
import assert from 'node:assert/strict';

import {
  API_ENDPOINTS,
  apiRequest,
  clearApiClientCache,
  setAuthToken,
  setRuntimeBackendConfig,
} from '../src/services/apiClient.js';

test('apiClient deduplicates in-flight GETs, caches public catalogs with ETag/304, and never caches PHI', async () => {
  const originalFetch = globalThis.fetch;
  setRuntimeBackendConfig({ enabled: true });
  setAuthToken('test-token-123');
  clearApiClientCache();

  const calls = [];
  let currentEtag = 'W/"abc123"';
  let publicPayloadVersion = 1;

  globalThis.fetch = async (url, init = {}) => {
    calls.push({ url, headers: init.headers || {}, method: init.method || 'GET' });
    await new Promise((resolve) => setTimeout(resolve, 15));

    if (url.includes('/medical-systems')) {
      const inm = init.headers?.['If-None-Match'];
      if (inm === currentEtag) {
        return new Response(null, {
          status: 304,
          headers: { ETag: currentEtag },
        });
      }
      return new Response(JSON.stringify({ systems: [{ key: 'allopathy', version: publicPayloadVersion }] }), {
        status: 200,
        headers: {
          'Content-Type': 'application/json',
          ETag: currentEtag,
          'Cache-Control': 'public, max-age=60, stale-while-revalidate=300',
        },
      });
    }

    return new Response(JSON.stringify({ appointments: [{ id: 'appt_1' }] }), {
      status: 200,
      headers: {
        'Content-Type': 'application/json',
        'Cache-Control': 'no-store',
      },
    });
  };

  try {
    // 1. Concurrent identical GETs share one network request
    const [a, b] = await Promise.all([
      apiRequest(API_ENDPOINTS.MEDICAL_SYSTEMS),
      apiRequest(API_ENDPOINTS.MEDICAL_SYSTEMS),
    ]);
    assert.equal(calls.length, 1);
    assert.deepEqual(a, b);
    // Caller mutation must not corrupt cached copy
    a.systems[0].key = 'mutated';

    // 2. Subsequent call within 60s TTL serves immediately from cache (0 extra fetch)
    const cached = await apiRequest(API_ENDPOINTS.MEDICAL_SYSTEMS);
    assert.equal(calls.length, 1);
    assert.equal(cached.systems[0].key, 'allopathy');

    // 3. Stale TTL triggers If-None-Match ETag revalidation (simulate via bypass? No, check PHI + logout clear)
    // PHI route must NEVER be cached across calls
    await apiRequest(API_ENDPOINTS.APPOINTMENTS);
    await apiRequest(API_ENDPOINTS.APPOINTMENTS);
    const apptCalls = calls.filter((c) => c.url.includes('/appointments'));
    assert.equal(apptCalls.length, 2);
    assert.equal(apptCalls[0].headers['If-None-Match'], undefined);
    assert.equal(apptCalls[1].headers['If-None-Match'], undefined);

    // 4. Logout clears cache & in-flight map
    publicPayloadVersion = 2;
    setAuthToken(null);
    const afterLogout = await apiRequest(API_ENDPOINTS.MEDICAL_SYSTEMS);
    assert.equal(afterLogout.systems[0].version, 2);
    assert.equal(calls.length, 4);
  } finally {
    globalThis.fetch = originalFetch;
    clearApiClientCache();
    setAuthToken(null);
    setRuntimeBackendConfig({ enabled: false });
  }
});

test('apiClient revalidates expired public catalog entry with If-None-Match and handles 304', async () => {
  const originalFetch = globalThis.fetch;
  const originalNow = Date.now;
  let nowMs = 1_000_000;
  Date.now = () => nowMs;

  setRuntimeBackendConfig({ enabled: true });
  clearApiClientCache();

  const headersSeen = [];
  globalThis.fetch = async (_url, init = {}) => {
    headersSeen.push(init.headers || {});
    if (init.headers?.['If-None-Match'] === 'W/"etag-v1"') {
      return new Response(null, { status: 304, headers: { ETag: 'W/"etag-v1"' } });
    }
    return new Response(JSON.stringify({ domains: ['cardiology'] }), {
      status: 200,
      headers: { 'Content-Type': 'application/json', ETag: 'W/"etag-v1"' },
    });
  };

  try {
    const first = await apiRequest(API_ENDPOINTS.TAXONOMY_DOMAINS);
    assert.deepEqual(first, { domains: ['cardiology'] });
    assert.equal(headersSeen.length, 1);

    // Advance past 60s TTL
    nowMs += 65_000;
    const revalidated = await apiRequest(API_ENDPOINTS.TAXONOMY_DOMAINS);
    assert.deepEqual(revalidated, { domains: ['cardiology'] });
    assert.equal(headersSeen.length, 2);
    assert.equal(headersSeen[1]['If-None-Match'], 'W/"etag-v1"');

    // Refreshed TTL serves cached value without hitting network again
    nowMs += 10_000;
    const warmAgain = await apiRequest(API_ENDPOINTS.TAXONOMY_DOMAINS);
    assert.deepEqual(warmAgain, { domains: ['cardiology'] });
    assert.equal(headersSeen.length, 2);
  } finally {
    Date.now = originalNow;
    globalThis.fetch = originalFetch;
    clearApiClientCache();
    setRuntimeBackendConfig({ enabled: false });
  }
});
