/**
 * Reversible runtime switches for visual depth layering and the Medmini assistant.
 * Disabling either flag restores the corresponding baseline without altering app data
 * or disabling the other capability.
 */
export const FEATURE_FLAGS = {
  VISUAL_DEPTH_ENABLED: true,
  MEDMINI_ENABLED: true,
};

/**
 * Returns whether layered 3D visual depth and dimensional control styling are active.
 * @param {boolean} [override]
 * @returns {boolean}
 */
export function isVisualDepthEnabled(override) {
  if (typeof override === 'boolean') return override;
  return FEATURE_FLAGS.VISUAL_DEPTH_ENABLED !== false;
}

/**
 * Returns whether the Medmini floating assistant and chat modal are active.
 * @param {boolean} [override]
 * @returns {boolean}
 */
export function isMedminiEnabled(override) {
  if (typeof override === 'boolean') return override;
  return FEATURE_FLAGS.MEDMINI_ENABLED !== false;
}
