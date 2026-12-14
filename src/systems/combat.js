import { XP_REWARDS } from './progression.js';

const CUB_ACTORS = new Set(['Bramble', 'Clover', 'Biscuit']);

export function actorNameFor(by, player) {
  if (by === player) return 'Bramble';
  if (by?.name) return by.name;
  return by?.car ? 'Vehicle' : 'Unknown';
}

/** Return unique littermate contributors whose latest hit is still recent. */
export function getRecentCubContributors(human, now, windowSeconds = 6) {
  const latest = new Map();
  for (const contribution of human.contributions || []) {
    if (CUB_ACTORS.has(contribution.actor)
      && Number.isFinite(contribution.at)
      && now - contribution.at >= 0
      && now - contribution.at <= windowSeconds) {
      latest.set(contribution.actor, Math.max(latest.get(contribution.actor) || -Infinity, contribution.at));
    }
  }

  // Preserve compatibility with V7 bodies created before contribution arrays existed.
  if (!latest.size) {
    for (const [actor, at] of Object.entries(human.tags || {})) {
      if (CUB_ACTORS.has(actor) && Number.isFinite(at) && now - at >= 0 && now - at <= windowSeconds) {
        latest.set(actor, at);
      }
    }
  }

  return [...latest.entries()].map(([actor, at]) => ({ actor, at }));
}

export function applyHumanHit(state, human, by, amount, stun = 0.35, deps = {}) {
  if (!human || human.dead) return false;
  const actor = actorNameFor(by, state.p);
  human.tags ||= {};
  human.tags[actor] = state.time;
  human.contributions ||= [];
  human.contributions.push({
    actor,
    at: state.time,
    damage: amount,
    source: by?.car ? 'vehicle' : 'bear'
  });
  human.contributions = human.contributions
    .filter((entry) => state.time - entry.at <= 8)
    .slice(-12);
  human.lastHitBy = actor;
  human.lastHitAt = state.time;
  human.hp -= amount;
  human.stun = Math.max(human.stun || 0, human.guard ? stun * 0.7 : stun);
  human.hit = 0.18;
  if (human.guard) human.attack = Math.max(human.attack || 0, 0.35);
  if (human.hp <= 0) deps.defeat?.(human, by);
  return true;
}

/** Resolve a kill while keeping vehicle deaths distinct from cub kills. */
export function resolveHumanDefeat(state, human, by = state.p, deps = {}) {
  if (!human || human.dead) return false;
  human.dead = true;
  human.deathAt = state.time;
  human.killedBy = actorNameFor(by, state.p);

  const recentContributors = getRecentCubContributors(human, state.time, 6);
  const involved = !by?.car || recentContributors.length > 0;
  if (involved) state.waveKills += 1;

  const name = actorNameFor(by, state.p);
  const assist = !by?.car && recentContributors.some((entry) => entry.actor !== name);
  deps.addFeed?.(name, by?.car ? 'bumper' : by === state.p ? 'claw' : 'pounce', human.role || 'Visitor');

  if (assist) {
    deps.addFeed?.(name, 'pack assist', human.role || 'Visitor');
    deps.award?.(state.p.talents?.lungs ? 120 : 80);
    deps.gainXP?.(state.p.talents?.lungs ? XP_REWARDS.packAssistWithLungs : XP_REWARDS.packAssist);
    if (state.p.talents?.lungs) state.p.energy = Math.min(100, state.p.energy + 12);
    deps.float?.(human.x, human.y - 40, 'PACK ASSIST', deps.palette?.gold || '#e8b75d');
  }

  if (by === state.p) {
    state.kills += 1;
    deps.gainXP?.(human.rare ? XP_REWARDS.rare : human.guard ? XP_REWARDS.guard : XP_REWARDS.ordinary);
    if (human.guard) state.p.enemyWins += 1;
    state.combo += 1;
    state.comboTime = 3;
    deps.award?.((human.guard ? 180 : 100) + Math.min(10, state.combo - 1) * 15);
    if (state.combo >= 2) {
      state.streakText = ['', '', 'DOUBLE KILL!', 'TRIPLE KILL!', 'MULTI KILL!', 'MONSTROUS SPREE!'][state.combo]
        || `KILLER CUB!${state.combo > 6 ? `  ${state.combo}` : ''}`;
      state.announcer = 1.5;
      state.shake = Math.min(14, 4 + state.combo);
      deps.snd?.(220 + state.combo * 65, 0.23, 'triangle', 400 + state.combo * 75, 0.05);
    }
  } else if (!by?.car) {
    by.kills = (by.kills || 0) + 1;
    by.jump = Math.max(by.jump || 0, .38);
    by.pose = null;
  } else if (recentContributors.some((entry) => entry.actor === 'Bramble')) {
    // A vehicle can finish a cub-started encounter, but never becomes a Bramble kill.
    deps.gainXP?.(XP_REWARDS.vehicleAssist);
    deps.award?.(60);
  }

  if (human.rare && involved) {
    state.rareWins += 1;
    state.meta.trophies += 1;
    deps.earn?.(4);
    deps.toast?.('Trophy · +4 tokens', 3);
  }
  if (human.role === 'Documentary filmmaker' && involved) {
    state.props.push({ x: human.x + 12, y: human.y + 12, kind: 'cameraLoot', r: 16, dead: false });
  }

  state.bodies.push({
    x: human.x,
    y: human.y,
    angle: human.angle,
    color: human.color,
    skin: human.skin,
    life: 42,
    claim: by === state.p ? 5 : by?.car ? 0 : 3,
    owner: name,
    source: by?.car ? 'vehicle' : 'bear'
  });
  deps.burst?.(human.x, human.y, deps.palette?.paper || '#f0dfb7', 10);
  deps.snd?.(120, 0.12, 'triangle', 55, 0.03);
  return true;
}
