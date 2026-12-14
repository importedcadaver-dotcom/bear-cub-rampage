import { staggerSibling } from './siblingAI.js';

const distance = (a, b) => Math.hypot(a.x - b.x, a.y - b.y);
const clamp = (value, min, max) => Math.max(min, Math.min(max, value));

/** Oriented-rectangle contact against a vehicle's visible body. */
export function vehicleContact(car, object) {
  const dx = object.x - car.x;
  const dy = object.y - car.y;
  const along = dx * Math.cos(car.angle) + dy * Math.sin(car.angle);
  const side = -dx * Math.sin(car.angle) + dy * Math.cos(car.angle);
  return Math.abs(along) < (car.truck ? 57 : 46) && Math.abs(side) < 30;
}

/** Catch a fast vehicle crossing an actor between simulation frames. */
export function sweptVehicleContact(car, object, previous = null) {
  if (vehicleContact(car, object)) return true;
  if (!previous || car.parked) return false;
  const dx = car.x - previous.x;
  const dy = car.y - previous.y;
  const lengthSquared = dx * dx + dy * dy;
  if (lengthSquared < 0.001) return false;
  const t = clamp(((object.x - previous.x) * dx + (object.y - previous.y) * dy) / lengthSquared, 0, 1);
  const closestX = previous.x + dx * t;
  const closestY = previous.y + dy * t;
  return Math.hypot(object.x - closestX, object.y - closestY) < (car.truck ? 37 : 31);
}

export function buildTraffic(state, { roadLoop, lotLoop, carColors }) {
  state.cars = [];
  state.worldClock = 0;
  for (let i = 0; i < 8; i++) {
    const edge = i % 4;
    const a = roadLoop[edge];
    const b = roadLoop[(edge + 1) % 4];
    const fraction = i < 4 ? 0.25 : 0.75;
    const x = a.x + (b.x - a.x) * fraction;
    const y = a.y + (b.y - a.y) * fraction;
    state.cars.push({
      id: `road-${i}`,
      name: i % 3 === 0 ? 'Pickup' : 'Sedan',
      x, y, prevX: x, prevY: y, edge,
      angle: Math.atan2(b.y - a.y, b.x - a.x),
      speed: 155 + i * 11,
      color: carColors[i % 5],
      truck: i % 3 === 0,
      horn: 0,
      parked: false
    });
  }
  for (let i = 0; i < 3; i++) {
    const edge = i * 2;
    const a = lotLoop[edge];
    const b = lotLoop[(edge + 1) % lotLoop.length];
    const x = (a.x + b.x) / 2;
    const y = (a.y + b.y) / 2;
    state.cars.push({
      id: `lot-${i}`,
      name: 'Sedan',
      x, y, prevX: x, prevY: y, edge, path: lotLoop,
      angle: Math.atan2(b.y - a.y, b.x - a.x),
      speed: 95 + i * 9,
      color: carColors[(i + 2) % 5],
      truck: false,
      horn: 0,
      parked: false
    });
  }
  for (let row = 0; row < 2; row++) {
    for (let i = 0; i < 8; i++) {
      if ((i + row) % 3 === 1) continue;
      const x = 4280 + i * 93;
      const y = row ? 1770 : 1510;
      state.cars.push({
        id: `parked-${row}-${i}`,
        name: 'Parked vehicle',
        x, y, prevX: x, prevY: y,
        angle: row ? Math.PI / 2 : -Math.PI / 2,
        parked: true,
        color: carColors[(i + row) % 5],
        truck: i % 3 === 0,
        horn: 0,
        speed: 0
      });
    }
  }
  return state.cars;
}

function knockAway(object, source, amount, width, height) {
  let dx = object.x - source.x;
  let dy = object.y - source.y;
  let length = Math.hypot(dx, dy);
  if (length < 0.001) {
    dx = -Math.cos(source.angle || 0);
    dy = -Math.sin(source.angle || 0);
    length = 1;
  }
  object.x = clamp(object.x + dx / length * amount, 25, width - 25);
  object.y = clamp(object.y + dy / length * amount, 25, height - 25);
  return { x: dx / length, y: dy / length };
}

/** Move both preserved traffic loops and resolve attributed collisions. */
export function updateTraffic(state, dt, deps = {}) {
  const width = deps.worldWidth || 6400;
  const height = deps.worldHeight || 4000;
  const roadLoop = deps.roadLoop || [];
  const contact = deps.vehicleContact || vehicleContact;
  const sweptContact = deps.sweptVehicleContact || ((car, object, previous) =>
    contact(car, object) || sweptVehicleContact(car, object, previous));

  for (const car of state.cars || []) {
    if (car.parked) {
      const d = distance(state.p, car);
      if (d < 36 && d > 0) {
        state.p.x = car.x + (state.p.x - car.x) * 36 / d;
        state.p.y = car.y + (state.p.y - car.y) * 36 / d;
      }
      continue;
    }

    const previous = { x: car.x, y: car.y };
    car.prevX = car.x;
    car.prevY = car.y;
    const path = car.path || roadLoop;
    const target = path[(car.edge + 1) % path.length];
    const d = distance(car, target);
    if (d < car.speed * dt) {
      car.x = target.x;
      car.y = target.y;
      car.edge = (car.edge + 1) % path.length;
    }
    const next = path[(car.edge + 1) % path.length];
    car.angle = Math.atan2(next.y - car.y, next.x - car.x);
    car.x += Math.cos(car.angle) * car.speed * dt;
    car.y += Math.sin(car.angle) * car.speed * dt;
    car.horn = Math.max(0, (car.horn || 0) - dt);

    if (!state.returning && distance(state.p, car) < 150 && car.horn <= 0) {
      car.horn = 2;
      deps.float?.(car.x, car.y - 45, 'BEEP!', deps.palette?.gold || '#e8b75d');
      deps.snd?.(160, 0.25, 'square', 145, 0.027);
    }

    if (!state.returning && state.p.invuln <= 0 && sweptContact(car, state.p, previous)) {
      state.p.roadHits = (state.p.roadHits || 0) + 1;
      deps.damage?.(car.truck ? 36 : 25, car);
      state.p.tumble = 0.5;
      knockAway(state.p, car, 75, width, height);
      if (state.mode !== 'play') return;
    }

    for (const human of state.humans || []) {
      if (human.dead || state.time < (human.vehicleHitUntil || 0)) continue;
      if (!sweptContact(car, human, previous)) continue;

      const push = knockAway(human, car, car.truck ? 34 : 27, width, height);
      human.vehicleHitUntil = state.time + 0.85;
      human.panic = Math.max(human.panic || 0, 3.2);
      human.lastThreat = Math.atan2(car.y - human.y, car.x - human.x);
      human.stun = Math.max(human.stun || 0, 0.42);
      const actor = { name: car.truck ? 'Pickup' : 'Sedan', car: true, vehicleId: car.id };
      // Preserve V7's one-impact kill semantics while improving swept contact detection.
      deps.hitHuman?.(human, actor, Math.max(1, human.hp || 1), 0.5);
      human.vx = push.x * 90;
      human.vy = push.y * 90;
    }

    if (state.returning) continue;

    for (const sibling of state.siblings || []) {
      if (state.time < (sibling.vehicleStunUntil || 0)) continue;
      if (!sweptContact(car, sibling, previous)) continue;
      sibling.vehicleStunUntil = state.time + 1.05;
      (deps.staggerSibling || staggerSibling)(sibling, {
        stun: car.truck ? 0.95 : 0.72,
        retreat: car.truck ? 2.0 : 1.55,
        recovery: 0.8,
        knockback: car.truck ? 46 : 36,
        from: car
      });
    }
  }
}
