const distance = (a, b) => Math.hypot(a.x - b.x, a.y - b.y);
const clamp = (value, min, max) => Math.max(min, Math.min(max, value));

/** Apply a recoverable stagger without introducing a sibling health system. */
export function staggerSibling(sibling, {
  stun = 0.7,
  retreat = 1.5,
  recovery = 0.65,
  knockback = 32,
  from = null,
  onStagger = null
} = {}) {
  sibling.stun = Math.max(sibling.stun || 0, stun);
  sibling.retreat = Math.max(sibling.retreat || 0, retreat);
  sibling.recovery = Math.max(sibling.recovery || 0, recovery);
  sibling.attackCooldown = Math.max(sibling.attackCooldown || sibling.cd || 0, 0.55);
  sibling.cd = sibling.attackCooldown;
  sibling.target = null;
  sibling.targetKind = 'recover';
  sibling.pose = 'sit';

  if (from) {
    const dx = sibling.x - from.x;
    const dy = sibling.y - from.y;
    const length = Math.hypot(dx, dy) || 1;
    sibling.x += (dx / length) * knockback;
    sibling.y += (dy / length) * knockback;
    sibling.angle = Math.atan2(dy, dx);
  }
  onStagger?.(sibling);
  return sibling;
}

function nearestFood(sibling, bodies, radius) {
  return bodies
    .filter((body) => !body.dead && (body.owner === sibling.name || !(body.claim > 0)))
    .map((body) => ({ body, distance: distance(sibling, body) }))
    .filter((entry) => entry.distance < radius)
    .sort((a, b) => a.distance - b.distance)[0]?.body || null;
}

function selectPrey(sibling, state, deps, isClover) {
  const range = sibling.signal > 0 ? 720 : 540;
  const candidates = state.humans.filter((human) =>
    !human.dead && distance(human, state.p) < range && distance(human, sibling) < 700
  );
  if (!candidates.length) return null;

  if (isClover) {
    const protective = candidates
      .filter((human) => human.guard && distance(human, state.p) < 270)
      .sort((a, b) => {
        const aThreat = (a.windupTarget === state.p ? -120 : 0) + distance(a, state.p) * 0.35;
        const bThreat = (b.windupTarget === state.p ? -120 : 0) + distance(b, state.p) * 0.35;
        return distance(sibling, a) + aThreat - distance(sibling, b) - bThreat;
      })[0];
    if (protective) return protective;

    return candidates.sort((a, b) => {
      const score = (human) => distance(sibling, human)
        + (human.guard ? -175 : 0)
        + (human.hp || 1) * 5
        + (human.panic > 0 ? -12 : 0);
      return score(a) - score(b);
    })[0];
  }

  // Biscuit is opportunistic: weak and frightened visitors are worth chasing.
  return candidates.sort((a, b) => {
    const score = (human) => distance(sibling, human)
      + (human.hp || 1) * 48
      - (human.panic > 0 ? 135 : 0)
      - (human.hp <= 1 ? 24 : 0)
      + (human.guard ? 35 : 0);
    return score(a) - score(b);
  })[0];
}

function interceptPoint(human, leadSeconds) {
  const speed = human.speed || 0;
  const angle = human.angle || 0;
  const lead = Math.min(95, speed * leadSeconds);
  return {
    x: human.x + Math.cos(angle) * lead,
    y: human.y + Math.sin(angle) * lead
  };
}

function moveToward(sibling, target, speed, dt, deps) {
  const d = distance(sibling, target);
  if (d <= 1) return d;
  const angle = Math.atan2(target.y - sibling.y, target.x - sibling.x);
  sibling.angle = angle;
  const step = Math.min(d, speed * dt);
  sibling.x += Math.cos(angle) * step;
  sibling.y += Math.sin(angle) * step;
  sibling.vx = Math.cos(angle) * (step / Math.max(dt, 0.001));
  sibling.vy = Math.sin(angle) * (step / Math.max(dt, 0.001));
  sibling.step = (sibling.step || 0) + dt * 11;
  deps.resolve?.(sibling, 12);
  return d;
}

function cloverFlankPoint(sibling, human) {
  const direction = human.angle || 0;
  const sideValue = (sibling.x - human.x) * -Math.sin(direction)
    + (sibling.y - human.y) * Math.cos(direction);
  const side = sideValue < 0 ? -1 : 1;
  return {
    x: human.x - Math.cos(direction) * 18 - Math.sin(direction) * side * 48,
    y: human.y - Math.sin(direction) * 18 + Math.cos(direction) * side * 48
  };
}

/** Independent companion decision loop for Clover and Biscuit. */
export function updateSiblings(state, dt, deps = {}) {
  const dist = deps.dist || distance;
  const hasLOS = deps.hasLOS || (() => true);
  const inCone = deps.inCone || (() => true);
  const hitHuman = deps.hitHuman || (() => {});
  const blood = deps.blood || (() => {});
  const float = deps.float || (() => {});
  const toast = deps.toast || (() => {});
  const palette = deps.palette || { gold: '#e8b75d' };

  for (const sibling of state.siblings) {
    sibling.attackCooldown = Math.max(0, (sibling.attackCooldown ?? sibling.cd ?? 0) - dt);
    sibling.cd = sibling.attackCooldown;
    for (const key of ['swipe', 'bite', 'talk', 'stun', 'retreat', 'signal']) {
      sibling[key] = Math.max(0, (sibling[key] || 0) - dt);
    }

    if (sibling.stun > 0) {
      sibling.pose = 'sit';
      sibling.vx = 0;
      sibling.vy = 0;
      continue;
    }

    if (sibling.retreat > 0) {
      const safe = {
        x: state.p.x - Math.cos(state.p.angle || 0) * 110,
        y: state.p.y - Math.sin(state.p.angle || 0) * 110
      };
      sibling.pose = null;
      sibling.target = null;
      sibling.targetKind = 'retreat';
      moveToward(sibling, safe, sibling.speed * 0.92, dt, deps);
      continue;
    }

    if (sibling.recovery > 0) {
      sibling.recovery = Math.max(0, sibling.recovery - dt);
      const side = sibling.name === 'Clover' ? -1 : 1;
      const recoverTo = {
        x: state.p.x - Math.cos(state.p.angle || 0) * 55 + Math.cos((state.p.angle || 0) + side * 1.1) * 40,
        y: state.p.y - Math.sin(state.p.angle || 0) * 55 + Math.sin((state.p.angle || 0) + side * 1.1) * 40
      };
      sibling.pose = null;
      sibling.target = null;
      sibling.targetKind = 'recovery';
      moveToward(sibling, recoverTo, sibling.speed * 0.78, dt, deps);
      continue;
    }

    const isClover = sibling.name === 'Clover';
    const protectiveGuard = isClover && state.humans
      .filter((human) => !human.dead && human.guard && dist(human, state.p) < 270)
      .sort((a, b) => dist(sibling, a) + dist(a, state.p) * 0.35 - (a.windupTarget === state.p ? 120 : 0)
        - dist(sibling, b) - dist(b, state.p) * 0.35 + (b.windupTarget === state.p ? 120 : 0))[0];
    let prey = protectiveGuard || selectPrey(sibling, state, deps, isClover);
    let food = nearestFood(sibling, state.bodies, isClover ? 165 : 340 + (sibling.jealousy || 0) * 2);
    if (!isClover && food?.owner === 'Bramble' && dist(state.p, food) < 130) {
      sibling.jealousy = Math.min(100, (sibling.jealousy || 0) + dt * 4);
    }

    // Clover breaks off food-seeking to protect Bramble from a nearby guard.
    // Biscuit will grab a nearby unclaimed meal even when prey is available.
    if (protectiveGuard) food = null;
    else if (prey && food && !( !isClover && dist(sibling, food) < 155 )) food = null;

    let target = prey || food;
    let targetKind = prey ? 'human' : food ? 'food' : 'follow';
    if (sibling.retreat > 0) {
      target = {
        x: state.p.x - Math.cos(state.p.angle || 0) * 110,
        y: state.p.y - Math.sin(state.p.angle || 0) * 110
      };
      targetKind = 'retreat';
    } else if (!target) {
      const side = isClover ? 1.7 : -1.7;
      target = {
        x: state.p.x + Math.cos((state.p.angle || 0) + side) * 115,
        y: state.p.y + Math.sin((state.p.angle || 0) + side) * 115
      };
    }

    sibling.target = prey || food || null;
    sibling.targetKind = targetKind;
    sibling.pose = null;

    let approach = target;
    if (prey && !isClover && prey.panic > 0) approach = interceptPoint(prey, 0.52);
    if (prey && isClover) approach = cloverFlankPoint(sibling, prey);

    const d = dist(sibling, approach);
    if (prey && sibling.attackCooldown <= 0 && d < (isClover ? 44 : 72)
      && dist(sibling, prey) < 76 && hasLOS(sibling, prey) && inCone(sibling, prey)) {
      sibling.attackCooldown = isClover ? 0.92 : 0.68;
      sibling.cd = sibling.attackCooldown;
      sibling.swipe = 0.2;
      hitHuman(prey, sibling, 1, isClover ? 0.9 : 0.32);
      if (sibling.talk <= 0) {
        const bark = deps.dialogue?.(sibling.name, isClover ? 'protect' : 'attack');
        if (bark) { toast(sibling.name + ': ' + bark, 0); sibling.talk = 8; }
      }
      if (isClover) {
        prey.pinTime = Math.max(prey.pinTime || 0, 1.35);
        prey.pinBy = 'Clover';
        prey.panic = Math.max(0, (prey.panic || 0) - 0.6);
      }
    } else if (food && d < 46 && sibling.attackCooldown <= 0) {
      if (!food.dead && (food.owner === sibling.name || !(food.claim > 0))) {
        food.dead = true;
        sibling.eaten = (sibling.eaten || 0) + 1;
        sibling.bite = 0.45;
        sibling.attackCooldown = 1.5;
        sibling.cd = sibling.attackCooldown;
        // V6's stolen counter specifically tracks taking Bramble's meal.
        const stole = food.owner === 'Bramble';
        if (stole) {
          sibling.stolen = (sibling.stolen || 0) + 1;
          sibling.jealousy = Math.max(0, (sibling.jealousy || 0) - 8);
        }
        blood(food.x, food.y);
        float(sibling.x, sibling.y - 34, stole ? 'STOLEN!' : 'CHOMP!', palette.gold);
        if (sibling.talk <= 0) {
          const line = deps.dialogue?.(sibling.name, 'steal', { stole, jealousy: sibling.jealousy })
            || (stole ? (isClover ? 'Sorry! I was hungry!' : 'Mine now! Mama gonna like me!') : (isClover ? 'I got one! Look look!' : 'Mmm! I not sharing!'));
          toast(sibling.name + ': ' + line);
          sibling.talk = 7;
        }
      }
    } else if (d > (prey ? 34 : food ? 25 : 20)) {
      let speed = sibling.speed * (sibling.signal > 0 ? 1.22 : 1);
      speed *= 1 + (sibling.jealousy || 0) / 850;
      if (prey && state.p.talents?.stride) speed *= 1.12;
      if (prey && !isClover && prey.panic > 0) speed *= 1.04;
      moveToward(sibling, approach, speed, dt, deps);
    } else {
      sibling.vx = 0;
      sibling.vy = 0;
    }

    if (sibling.targetKind === 'follow' && !prey && !food) {
      sibling.pose = dist(sibling, target) < 24 ? 'sit' : null;
    }
    deps.resolve?.(sibling, 12);
    sibling.x = clamp(sibling.x, 25, (deps.worldWidth || 6400) - 25);
    sibling.y = clamp(sibling.y, 25, (deps.worldHeight || 4000) - 25);
  }
}
