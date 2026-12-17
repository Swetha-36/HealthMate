/**
 * Explicit Medmini character & conversation state machine.
 * Pure state/transition logic so sprite animation, chat UI, and tests share
 * identical state rules without relying on UI timers or hidden globals.
 */

export const MEDMINI_STATES = {
  IDLE: 'idle',
  GREETING: 'greeting',
  LISTENING: 'listening',
  THINKING: 'thinking',
  SPEAKING: 'speaking',
  ACKNOWLEDGING: 'acknowledging',
  ERROR: 'error',
};

export const MEDMINI_STATE_LABELS = {
  [MEDMINI_STATES.IDLE]: 'Ready',
  [MEDMINI_STATES.GREETING]: 'Ready',
  [MEDMINI_STATES.LISTENING]: 'Listening…',
  [MEDMINI_STATES.THINKING]: 'Thinking…',
  [MEDMINI_STATES.SPEAKING]: 'Speaking',
  [MEDMINI_STATES.ACKNOWLEDGING]: 'Ready',
  [MEDMINI_STATES.ERROR]: 'Ready',
};

/**
 * Normalizes any unknown pose to IDLE so callers never mount invalid sheets.
 * @param {string} state
 * @returns {string}
 */
export function normalizeMedminiState(state) {
  if (Object.values(MEDMINI_STATES).includes(state)) {
    return state;
  }
  return MEDMINI_STATES.IDLE;
}

/**
 * Determines whether a sprite state plays once and transitions to IDLE vs looping.
 * @param {string} state
 * @returns {boolean}
 */
export function isOneShotMedminiState(state) {
  return (
    state === MEDMINI_STATES.GREETING ||
    state === MEDMINI_STATES.ACKNOWLEDGING
  );
}

/**
 * Computes frame grid cell offset (0-based col, row) for a row-major sheet.
 * @param {number} frameIndex
 * @param {{ columns?: number, frameCount?: number }} [spec]
 * @returns {{ frame: number, col: number, row: number }}
 */
export function getSpriteFramePosition(frameIndex, spec = {}) {
  const columns = Math.max(1, Number(spec.columns) || 6);
  const frameCount = Math.max(1, Number(spec.frameCount) || 1);
  const safeIdx = ((Math.floor(frameIndex) % frameCount) + frameCount) % frameCount;
  return {
    frame: safeIdx,
    col: safeIdx % columns,
    row: Math.floor(safeIdx / columns),
  };
}

/**
 * Resolves status badge label text for UI readout.
 * @param {string} state
 * @param {string | null} [customLabel]
 * @returns {string}
 */
export function getMedminiStatusLabel(state, customLabel = null) {
  if (typeof customLabel === 'string' && customLabel.trim().length > 0) {
    return customLabel.trim();
  }
  return MEDMINI_STATE_LABELS[normalizeMedminiState(state)] || 'Ready';
}
