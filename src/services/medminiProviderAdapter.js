/**
 * Narrow, disabled-by-default generative assistant backend adapter.
 *
 * Configuration requirements if enabling a connected clinic backend later:
 * 1. Provision an authenticated server-side AI gateway endpoint under your backend
 *    origin (never place vendor LLM API keys in app code or EXPO_PUBLIC_* variables).
 * 2. Require a verified patient bearer token from authSessionService and enforce
 *    read-only patient scope on the server.
 * 3. Present clear external-transmission disclosure before enabling remote turns.
 */

export const MEDMINI_PROVIDER_CONFIG = {
  enabled: false,
  mode: 'LOCAL_DETERMINISTIC',
  endpointPath: null,
  requiresAuthenticatedSession: true,
};

/**
 * Reports whether an external generative assistant provider is configured and enabled.
 * Always keeps local deterministic intent handling distinct from a remote model.
 */
export function getMedminiProviderStatus() {
  const configured = Boolean(
    MEDMINI_PROVIDER_CONFIG.enabled && MEDMINI_PROVIDER_CONFIG.endpointPath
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
 * Disabled-by-default adapter interface for future authenticated remote replies.
 * Never fabricates remote calls, endpoints, or secrets when disabled.
 *
 * @param {{ query: string, allowedContext?: object, signal?: AbortSignal }} params
 * @returns {Promise<{ usedRemote: boolean, reason: string, text?: string }>}
 */
export async function requestRemoteGenerativeReply({ query, allowedContext, signal }) {
  void query;
  void allowedContext;
  if (signal?.aborted) {
    return { usedRemote: false, reason: 'ABORTED' };
  }
  return {
    usedRemote: false,
    reason: 'PROVIDER_DISABLED',
  };
}
