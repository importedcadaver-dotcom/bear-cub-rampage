/**
 * Authoritative mutable game state.
 *
 * The V7 runtime used dozens of closure-scoped `let` bindings. Those bindings
 * are now represented as properties on this single sealed object so systems
 * share one source of truth without changing their gameplay semantics.
 */
export const GAME_STATE_FIELDS = Object.freeze([
  'sw', 'sh', 'dpr',
  'siblings', 'stains', 'terrain', 'selectedTrait', 'keys', 'mouse', 'mode', 'p',
  'humans', 'bodies', 'props', 'trees', 'grass', 'particles', 'texts',
  'wave', 'quota', 'waveKills', 'score', 'kills', 'eaten', 'time', 'spawn',
  'clearDelay', 'cam', 'shake', 'combo', 'comboTime', 'muted', 'audio', 'last',
  'toastTimer', 'best', 'hitstop', 'deathClock', 'ambient', 'footClock', 'rareQueue',
  'feedbackAt', 'shakeX', 'shakeY', 'toastCurrent', 'toastQueue', 'deathCause',
  'visitedZones', 'grassCache', 'treeIndex', 'motion', 'reducedMotion',
  'returning', 'approval', 'tokens', 'activeRegion', 'roundBase', 'cuddled',
  'rareSpawned', 'rareWins', 'roundRareBase', 'denOwned', 'meta',
  'feed', 'announcer', 'streakText', 'rarePing', 'projectiles', 'grain',
  'cars', 'worldClock', 'waypoint'
]);

export function createGameState() {
  return Object.seal(Object.fromEntries(GAME_STATE_FIELDS.map((field) => [field, undefined])));
}
