import { API_ENDPOINTS, apiRequest, getAuthToken, isRemoteEnabled } from './apiClient.js';

/**
 * MedMini remote backend adapter.
 * Keeps LOCAL_DETERMINISTIC mode as the safe offline/default baseline so all
 * unit tests and offline demos work without network calls or API keys.
 */
export const MEDMINI_PROVIDER_CONFIG = {
  enabled: false,
  mode: 'LOCAL_DETERMINISTIC',
  endpointPath: API_ENDPOINTS.MEDMINI_CHAT,
  requiresAuthenticatedSession: true,
};

/**
 * Reports whether an external generative assistant provider is configured and enabled.
 */
export function getMedminiProviderStatus() {
  const configured = Boolean(
    MEDMINI_PROVIDER_CONFIG.enabled && MEDMINI_PROVIDER_CONFIG.endpointPath,
  );
  return {
    enabled: configured,
    mode: configured ? 'REMOTE_AUTHENTICATED' : 'LOCAL_DETERMINISTIC',
    label: configured
      ? 'Connected clinic assistant (authenticated)'
      : 'On-device read-only assistant (offline local data)',
    externalTransmission: configured,
  };
}

/**
 * Calls POST /api/v1/medmini/chat when REMOTE mode is active and a patient token exists.
 * Never fabricates remote calls when offline or unauthenticated.
 *
 * @param {{
 *   query: string,
 *   screen?: string,
 *   language?: string,
 *   allowedContext?: object,
 *   signal?: AbortSignal,
 * }} params
 * @returns {Promise<{
 *   usedRemote: boolean,
 *   reason: string,
 *   text?: string,
 *   voiceScript?: string,
 *   suggestedTourId?: string | null,
 *   suggestedAction?: { type: string, label: string } | null,
 *   kbSources?: string[],
 *   source?: string,
 * }>}
 */
export async function requestRemoteGenerativeReply({
  query,
  screen = 'Home',
  language = 'en-IN',
  allowedContext,
  signal,
}) {
  if (signal?.aborted) {
    return { usedRemote: false, reason: 'ABORTED' };
  }
  if (!isRemoteEnabled() || !getAuthToken()) {
    return { usedRemote: false, reason: 'PROVIDER_DISABLED' };
  }
  try {
    const res = await apiRequest(API_ENDPOINTS.MEDMINI_CHAT, {
      method: 'POST',
      body: JSON.stringify({
        query: String(query || '').slice(0, 600),
        screen: String(screen || 'Home').slice(0, 80),
        language: String(language || 'en-IN').slice(0, 20),
        contextSummary: allowedContext || null,
      }),
      signal,
      timeoutMs: 9000,
    });
    if (res && typeof res.reply === 'string' && res.reply.trim()) {
      return {
        usedRemote: true,
        reason: 'OK',
        text: res.reply,
        voiceScript: res.voiceScript || res.reply,
        suggestedTourId: res.suggestedTourId || null,
        suggestedAction: res.suggestedAction || null,
        kbSources: Array.isArray(res.kbSources) ? res.kbSources : [],
        source: res.source || 'local_md',
      };
    }
    return { usedRemote: false, reason: 'EMPTY_RESPONSE' };
  } catch {
    return { usedRemote: false, reason: 'REMOTE_UNAVAILABLE' };
  }
}
