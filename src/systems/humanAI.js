import { GUARD_PROFILES } from '../world/parkData.js';

const distance = (a, b) => Math.hypot(a.x - b.x, a.y - b.y);
const clamp = (value, min, max) => Math.max(min, Math.min(max, value));
const normalize = (x, y) => {
  const length = Math.hypot(x, y) || 1;
  return { x: x / length, y: y / length };
};

export function getGuardProfile(human) {
  if (!human?.guard) return null;
  return GUARD_PROFILES[human.enemy] || GUARD_PROFILES.ranger;
}

export function buildHumanGrid(humans, cellSize = 150) {
  const cells = new Map();
  for (const human of humans) {
    if (human.dead) continue;
    const x = Math.floor(human.x / cellSize);
    const y = Math.floor(human.y / cellSize);
    const key = `${x},${y}`;
    if (!cells.has(key)) cells.set(key, []);
    cells.get(key).push(human);
  }
  return { cells, cellSize };
}

export function nearbyHumans(grid, human) {
  const out = [];
  const cx = Math.floor(human.x / grid.cellSize);
  const cy = Math.floor(human.y / grid.cellSize);
  for (let x = cx - 1; x <= cx + 1; x++) {
    for (let y = cy - 1; y <= cy + 1; y++) {
      out.push(...(grid.cells.get(`${x},${y}`) || []));
    }
  }
  return out;
}

function nearestPointOnPath(point, paths) {
  let best = null;
  for (const path of paths) {
    if (!path?.length) continue;
    for (let i = 0; i < path.length; i++) {
      const a = path[i];
      const b = path[(i + 1) % path.length];
      const dx = b.x - a.x;
      const dy = b.y - a.y;
      const lengthSquared = dx * dx + dy * dy || 1;
      const t = clamp(((point.x - a.x) * dx + (point.y - a.y) * dy) / lengthSquared, 0, 1);
      const candidate = { x: a.x + dx * t, y: a.y + dy * t };
      const d = distance(point, candidate);
      if (!best || d < best.distance) best = { ...candidate, distance: d };
    }
  }
  return best;
}

export function evaluateThreats(human, state, deps = {}) {
  const detected = deps.detected || ((observer, bear, radius) => distance(observer, bear) < radius);
  const profile = getGuardProfile(human);
  const radius = profile?.detectionRadius || (human.guard ? 350 : 190);
  const bears = [state.p, ...(state.siblings || [])].filter(Boolean);
  return bears
    .filter((bear) => detected(human, bear, radius))
    .map((bear) => ({
      bear,
      distance: distance(human, bear),
      score: distance(human, bear) - (bear === state.p ? 18 : 0)
    }))
    .sort((a, b) => a.score - b.score);
}

function separationVector(human, neighbors) {
  let x = 0;
  let y = 0;
  for (const other of neighbors) {
    if (other === human || other.dead) continue;
    const dx = human.x - other.x;
    const dy = human.y - other.y;
    const d = Math.hypot(dx, dy);
    if (d > 0 && d < 92) {
      const strength = (92 - d) / 92;
      x += (dx / d) * strength;
      y += (dy / d) * strength;
    }
  }
  return { x, y };
}

function obstacleVector(human, state, deps = {}) {
  const nearbyTrees = deps.nearbyTrees || ((a) => (state.trees || []).filter((tree) => distance(a, tree) < 130));
  const trees = nearbyTrees(human, human) || [];
  let x = 0;
  let y = 0;
  for (const tree of trees) {
    const dx = human.x - tree.x;
    const dy = human.y - tree.y;
    const d = Math.hypot(dx, dy) || 1;
    const safe = tree.r * 0.48 + 36;
    if (d < safe) {
      const strength = (safe - d) / safe;
      x += (dx / d) * strength * 1.8;
      y += (dy / d) * strength * 1.8;
    }
  }

  for (const car of state.cars || []) {
    const d = distance(human, car);
    if (!car.parked && deps.vehicleContact?.(car, human)) {
      let dx = human.x - car.x;
      let dy = human.y - car.y;
      if (Math.hypot(dx, dy) < 1) { dx = -Math.sin(car.angle || 0); dy = Math.cos(car.angle || 0); }
      const length = Math.hypot(dx, dy) || 1;
      x += dx / length * 2.8;
      y += dy / length * 2.8;
      continue;
    }
    if (car.parked) {
      if (d < 82 && d > 1) {
        const strength = (82 - d) / 82;
        x += ((human.x - car.x) / d) * strength * 1.7;
        y += ((human.y - car.y) / d) * strength * 1.7;
      }
      continue;
    }
    if (d > 125 || d < 1) continue;
    const future = {
      x: car.x + Math.cos(car.angle) * car.speed * 0.32,
      y: car.y + Math.sin(car.angle) * car.speed * 0.32
    };
    const predictedDistance = distance(human, future);
    if (predictedDistance < 78) {
      const strength = (78 - predictedDistance) / 78;
      const dx = human.x - future.x;
      const dy = human.y - future.y;
      const length = Math.hypot(dx, dy) || 1;
      x += (dx / length) * strength * 2.4;
      y += (dy / length) * strength * 2.4;
    }
  }
  return { x, y };
}

function roadVector(human, deps = {}) {
  // Only visitors in the arrival/parking area seek the marked road network.
  if (human.x < 3600 || human.x > 6250 || human.y < 1180 || human.y > 2110) return { x: 0, y: 0 };
  const nearest = nearestPointOnPath(human, [deps.roadLoop || [], deps.lotLoop || []]);
  if (!nearest || nearest.distance > 340 || nearest.distance < 12) return { x: 0, y: 0 };
  return normalize(nearest.x - human.x, nearest.y - human.y);
}

function herdVector(human, state, base) {
  const player = state.p;
  if (distance(human, player) > 255) return { x: 0, y: 0 };
  const awayFromPlayer = normalize(human.x - player.x, human.y - player.y);
  let best = null;
  for (const sibling of state.siblings || []) {
    const d = distance(human, sibling);
    if (d > 390 || d < 1) continue;
    const towardSibling = normalize(sibling.x - human.x, sibling.y - human.y);
    const alignment = towardSibling.x * awayFromPlayer.x + towardSibling.y * awayFromPlayer.y;
    if (alignment > 0.22 && (!best || d < best.distance)) best = { ...towardSibling, distance: d };
  }
  return best ? { x: best.x * 0.24, y: best.y * 0.24 } : { x: 0, y: 0 };
}

function escapeBase(human, threats) {
  let x = 0;
  let y = 0;
  for (const threat of threats) {
    const bear = threat.bear;
    const dx = human.x - bear.x;
    const dy = human.y - bear.y;
    const d = Math.hypot(dx, dy) || 1;
    const strength = 1 / Math.max(0.35, d / 180) ** 1.35;
    x += (dx / d) * strength;
    y += (dy / d) * strength;
  }
  if (Math.hypot(x, y) < 0.001) {
    const away = (human.lastThreat ?? human.angle ?? 0) + Math.PI;
    x = Math.cos(away);
    y = Math.sin(away);
  }
  return normalize(x, y);
}

function clearanceScore(point, human, neighbors, state, deps) {
  let score = 0;
  const nearbyTrees = deps.nearbyTrees || ((a) => (state.trees || []).filter((tree) => distance(a, tree) < 130));
  for (const tree of nearbyTrees(point, point) || []) {
    const clearance = distance(point, tree) - (tree.r * 0.48 + 18);
    if (clearance < 0) score -= 2.2 + Math.abs(clearance) / 20;
  }
  for (const other of neighbors) {
    if (other === human || other.dead) continue;
    const d = distance(point, other);
    if (d < 38) score -= (38 - d) / 18;
  }
  for (const car of state.cars || []) {
    const d = distance(point, car);
    const safeRadius = car.parked ? 54 : 52;
    if (d < safeRadius) score -= (safeRadius - d) / 22;
  }
  const width = deps.worldWidth || 6400;
  const height = deps.worldHeight || 4000;
  if (point.x < 28 || point.x > width - 28 || point.y < 28 || point.y > height - 28) score -= 5;
  return score;
}

/** Select an escape route that considers threats, crowds, trees, vehicles and roads. */
export function chooseEscapeDirection(human, threats, state, deps = {}, neighbors = []) {
  const base = escapeBase(human, threats);
  const separation = separationVector(human, neighbors);
  const obstacles = obstacleVector(human, state, deps);
  const road = roadVector(human, deps);
  const herd = herdVector(human, state, base);
  const combined = normalize(
    base.x * 1.9 + separation.x * 0.72 + obstacles.x * 1.45 + road.x * 0.22 + herd.x,
    base.y * 1.9 + separation.y * 0.72 + obstacles.y * 1.45 + road.y * 0.22 + herd.y
  );
  const centerAngle = Math.atan2(combined.y, combined.x);
  const offsets = [0, -0.2, 0.2, -0.42, 0.42, -0.7, 0.7, -1.0, 1.0, -1.35, 1.35];
  let bestAngle = centerAngle;
  let bestScore = -Infinity;
  for (const offset of offsets) {
    const angle = centerAngle + offset;
    const direction = { x: Math.cos(angle), y: Math.sin(angle) };
    const projected = { x: human.x + direction.x * 82, y: human.y + direction.y * 82 };
    const alignment = direction.x * base.x + direction.y * base.y;
    const roadAlignment = direction.x * road.x + direction.y * road.y;
    const herdAlignment = direction.x * herd.x + direction.y * herd.y;
    const score = alignment * 2.15 + roadAlignment * 0.22 + herdAlignment * 0.4
      + clearanceScore(projected, human, neighbors, state, deps);
    if (score > bestScore) {
      bestScore = score;
      bestAngle = angle;
    }
  }
  return bestAngle;
}

function moveHuman(human, angle, speed, dt, state, deps, neighbors) {
  const oldX = human.x;
  const oldY = human.y;
  human.angle = angle;
  if (human.pinTime > 0 && human.pinBy === 'Clover') speed *= 0.12;
  const separation = separationVector(human, neighbors);
  const obstacle = obstacleVector(human, state, deps);
  if (speed > 0 && (Math.hypot(separation.x, separation.y) > 0.01 || Math.hypot(obstacle.x, obstacle.y) > 0.01)) {
    const desired = normalize(
      Math.cos(angle) + separation.x * 0.32 + obstacle.x * 0.72,
      Math.sin(angle) + separation.y * 0.32 + obstacle.y * 0.72
    );
    angle = Math.atan2(desired.y, desired.x);
    human.angle = angle;
  }
  human.x += Math.cos(angle) * speed * dt;
  human.y += Math.sin(angle) * speed * dt;
  human.vx = (human.x - oldX) / Math.max(dt, 0.001);
  human.vy = (human.y - oldY) / Math.max(dt, 0.001);
  human.step = (human.step || 0) + dt * speed * 0.09;

  const width = deps.worldWidth || 6400;
  const height = deps.worldHeight || 4000;
  if (human.x < 24 || human.x > width - 24 || human.y < 24 || human.y > height - 24) {
    if (human.panic > 0) {
      if (human.x < 24 || human.x > width - 24) human.angle = Math.sin(human.angle) >= 0 ? Math.PI / 2 : -Math.PI / 2;
      else human.angle = Math.cos(human.angle) >= 0 ? 0 : Math.PI;
    } else {
      human.angle = Math.atan2(height / 2 - human.y, width / 2 - human.x);
    }
    human.x = clamp(human.x, 24, width - 24);
    human.y = clamp(human.y, 24, height - 24);
  }
  deps.keepOut?.(human);
  const nearbyTrees = deps.nearbyTrees || ((a) => (state.trees || []).filter((tree) => distance(a, tree) < 130));
  for (const tree of nearbyTrees(human, human) || []) {
    const radius = tree.r * 0.48 + 8;
    const d = distance(human, tree);
    if (d < radius) {
      const push = normalize(human.x - tree.x, human.y - tree.y);
      human.x = tree.x + push.x * radius;
      human.y = tree.y + push.y * radius;
    }
  }
}

function applyGuardAttack(human, profile, target, state, deps) {
  if (!target || (target !== state.p && !(state.siblings || []).includes(target))
    || distance(human, target) > profile.attackRange + 14 || !(deps.hasLOS?.(human, target) ?? true)) return false;
  if (target === state.p) {
    deps.damage?.(profile.damage + Math.min(state.wave || 1, 10), human);
    const dx = target.x - human.x;
    const dy = target.y - human.y;
    const length = Math.hypot(dx, dy) || 1;
    target.x = clamp(target.x + dx / length * (profile.knockback || 0), 25, (deps.worldWidth || 6400) - 25);
    target.y = clamp(target.y + dy / length * (profile.knockback || 0), 25, (deps.worldHeight || 4000) - 25);
    target.tumble = Math.max(target.tumble || 0, profile.impactTumble || 0);
    if (profile.specialBehavior === 'track-and-pursue') {
      target.sneak = false;
      target.markedUntil = Math.max(target.markedUntil || 0, state.time + (profile.markDuration || 3));
    }
    if (profile.energyDrain) state.p.energy = Math.max(0, state.p.energy - profile.energyDrain);
  } else {
    deps.staggerSibling?.(target, {
      stun: profile.siblingStun || 0.78,
      retreat: profile.siblingRetreat || 1.65,
      recovery: 0.7,
      knockback: profile.knockback,
      from: human
    });
    deps.float?.(target.x, target.y - 35, 'DAZED', deps.palette?.gold || '#e8b75d');
  }
  deps.burst?.(human.x, human.y, '#e8e5bd', 5);
  return true;
}

function updateGuard(human, profile, threats, state, dt, deps, neighbors) {
  let attackTarget = threats[0]?.bear || null;
  let target = attackTarget;
  let canAttack = Boolean(attackTarget);
  if (target) {
    human.lastKnownBear = { x: target.x, y: target.y, at: state.time, name: target.name || 'Bramble' };
  } else if (profile.specialBehavior === 'track-and-pursue' && human.lastKnownBear
    && state.time - human.lastKnownBear.at < profile.trackDuration) {
    target = human.lastKnownBear;
    canAttack = false;
  }

  if (profile.specialBehavior === 'territory-defender') {
    const post = { x: human.homeX ?? human.x, y: human.homeY ?? human.y };
    if (!target || distance(target, post) > profile.guardLeash) {
      target = distance(human, post) > 18 ? post : null;
      canAttack = false;
    }
  }

  if (target && profile.specialBehavior === 'interceptor') {
    const lead = profile.interceptLead;
    target = {
      x: target.x + Math.cos(target.angle || 0) * (target.speed || 0) * lead,
      y: target.y + Math.sin(target.angle || 0) * (target.speed || 0) * lead,
      original: target
    };
  }

  if (human.stun > 0) {
    human.windupTimer = 0;
    human.windupTarget = null;
    return;
  }

  if (human.windupTimer > 0) {
    human.windupTimer = Math.max(0, human.windupTimer - dt);
    if (human.windupTimer <= 0) {
      const victim = human.windupTarget;
      applyGuardAttack(human, profile, victim, state, deps);
      human.attack = profile.cooldown;
      human.windupTarget = null;
    }
  } else {
    human.attack = Math.max(0, (human.attack || 0) - dt);
  }

  if (!target) {
    if (profile.specialBehavior === 'territory-defender') {
      const post = { x: human.homeX ?? human.x, y: human.homeY ?? human.y };
      if (distance(human, post) > 18) {
        const angle = Math.atan2(post.y - human.y, post.x - human.x);
        moveHuman(human, angle, human.speed * 0.62, dt, state, deps, neighbors);
      }
    } else if (human.turn <= 0) {
      human.turn = (deps.rand || ((a, b) => a + Math.random() * (b - a)))(1, 3);
      human.angle += (deps.rand || ((a, b) => a + Math.random() * (b - a)))(-1.5, 1.5);
      moveHuman(human, human.angle, human.speed * 0.28, dt, state, deps, neighbors);
    } else {
      moveHuman(human, human.angle, human.speed * 0.18, dt, state, deps, neighbors);
    }
    return;
  }

  attackTarget = target.original || attackTarget || target;
  const d = distance(human, target);
  const angle = Math.atan2(target.y - human.y, target.x - human.x);
  human.angle = angle;

  let speedFactor = 0.9;
  if (profile.specialBehavior === 'territory-defender') speedFactor = 0.72;
  if (profile.specialBehavior === 'telegraphed-bruiser') speedFactor = 0.68;
  if (profile.specialBehavior === 'interceptor') speedFactor = 1.08;
  if (profile.specialBehavior === 'energy-disruptor') speedFactor = 0.86;
  if (d > profile.attackRange * 0.82) {
    moveHuman(human, angle, human.speed * speedFactor, dt, state, deps, neighbors);
  }

  if (canAttack && distance(human, attackTarget) <= profile.attackRange && human.attack <= 0 && human.windupTimer <= 0) {
    human.windupTimer = profile.windup;
    human.windupTarget = attackTarget;
    human.windupFacing = angle;
    human.attackTelegraph = true;
    if (profile.specialBehavior === 'territory-defender') deps.speech?.(human, 'Stay out of this campground!');
    else if (profile.specialBehavior === 'telegraphed-bruiser') deps.speech?.(human, 'Hold it right there!');
    else if (profile.specialBehavior === 'energy-disruptor') deps.speech?.(human, 'Animal control!');
    else if (profile.specialBehavior === 'interceptor') deps.speech?.(human, 'Cut them off!');
  }
  if (human.windupTimer <= 0) human.attackTelegraph = false;
}

/** Update the visitor crowd with bounded, local steering instead of full pathfinding. */
export function updateHumans(state, dt, deps = {}) {
  const rand = deps.rand || ((a, b) => a + Math.random() * (b - a));
  const pick = deps.pick || ((items) => items[Math.floor(Math.random() * items.length)]);
  const grid = buildHumanGrid(state.humans);
  const panicSnapshot = new Map((state.humans || []).map((human) => [human, human.panic || 0]));

  for (const human of state.humans) {
    if (human.dead) continue;
    human.hit = Math.max(0, (human.hit || 0) - dt);
    human.stun = Math.max(0, (human.stun || 0) - dt);
    human.panic = Math.max(0, (human.panic || 0) - dt);
    human.turn = (human.turn || 0) - dt;
    human.speechTime = Math.max(0, (human.speechTime || 0) - dt);
    human.pinTime = Math.max(0, (human.pinTime || 0) - dt);
    human.windupTimer = Math.max(0, human.windupTimer || 0);
    human.attack = human.attack ?? 0;
    human.attackTelegraph = human.windupTimer > 0;

    const neighbors = nearbyHumans(grid, human);
    const profile = getGuardProfile(human);
    const threats = evaluateThreats(human, state, deps);
    const closest = threats[0];

    if (!human.guard) {
      let groupPanic = 0;
      let groupThreat = null;
      for (const other of neighbors) {
        const otherPanic = panicSnapshot.get(other) || 0;
        if (other === human || other.dead || otherPanic <= 0) continue;
        const d = distance(human, other);
        if (d < 150) {
          const propagated = otherPanic * (1 - d / 150) * 0.72;
          if (propagated > groupPanic) { groupPanic = propagated; groupThreat = other; }
        }
      }
      if (groupPanic > human.panic) {
        human.panic = groupPanic;
        human.groupPanic = true;
        if (groupThreat) human.lastThreat = Math.atan2(groupThreat.y - human.y, groupThreat.x - human.x);
      }
    }

    if (closest) {
      if (!human.alert) {
        const message = human.rare
          ? (deps.rareSpeech?.[human.role] || 'This is not in the field guide!')
          : human.guard ? 'Everyone back!' : pick(['A bear cub!', 'Get off the trail!', 'Run!']);
        deps.speech?.(human, message);
      }
      human.alert = true;
      human.lastThreat = Math.atan2(closest.bear.y - human.y, closest.bear.x - human.x);
      if (!human.guard) human.panic = Math.max(human.panic, 2.1);
    } else if (!human.panic) {
      human.alert = false;
    }

    if (human.stun > 0) {
      human.vx = 0;
      human.vy = 0;
      if (human.guard) human.windupTimer = 0;
      continue;
    }

    if (human.guard) {
      updateGuard(human, profile || GUARD_PROFILES.ranger, threats, state, dt, deps, neighbors);
      continue;
    }

    if (human.panic > 0) {
      const angle = chooseEscapeDirection(human, threats, state, deps, neighbors);
      const speed = human.speed * 1.12;
      moveHuman(human, angle, speed, dt, state, deps, neighbors);
    } else if (human.turn <= 0) {
      human.turn = rand(1, 3);
      human.angle += rand(-1.5, 1.5);
      moveHuman(human, human.angle, human.speed * 0.4, dt, state, deps, neighbors);
    } else {
      moveHuman(human, human.angle, human.speed * 0.22, dt, state, deps, neighbors);
    }
  }
}
