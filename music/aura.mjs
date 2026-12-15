// The hero and its surrounding fragments share one clock. Only particles that
// finish a flight on this frame count toward growing or repairing the weave.
const TAU = Math.PI * 2;
export function createAura(auraCanvas, orbCanvas) {
  const ctx = auraCanvas.getContext('2d');
  const pieces = [];
  let seed = 723, width, height, cx, cy, radius, capacity, pull = 1, bulk = 1;
  const random = () => {
    seed = (Math.imul(1664525, seed) + 1013904223) >>> 0;
    return seed / 4294967296;
  };

  function resize() {
    const bounds = auraCanvas.getBoundingClientRect();
    const orb = orbCanvas.getBoundingClientRect();
    width = bounds.width;
    height = bounds.height;
    cx = orb.left - bounds.left + orb.width / 2;
    cy = orb.top - bounds.top + orb.height / 2;
    radius = orb.width * .365;
    const scale = Math.min(1.25, window.devicePixelRatio);
    auraCanvas.width = Math.round(width * scale);
    auraCanvas.height = Math.round(height * scale);
    ctx.setTransform(scale, 0, 0, scale, 0, 0);
    capacity = Math.max(6, Math.min(19, Math.round(width * height / 65000)));
    for (const piece of pieces) for (const dot of piece.dots) {
      if (dot.target) dot.target.reserved = false;
    }
    pieces.length = 0;
  }

  function spawn(age) {
    let x, y, distance;
    for (let i = 0; i < 24; i++) {
      x = 40 + random() * (width - 80);
      y = 18 + random() * (height - 36);
      distance = Math.hypot(x - cx, y - cy);
      if (distance < 1.27 * radius) continue;
      if (pieces.some(p => Math.abs(x - p.x) < 86 && Math.abs(y - p.y) < 40)) continue;
      break;
    }
    // A loose cloud of sparks, never letters, numerals, or symbols.
    const spread = 9 + 13 * random();
    const count = 55 + Math.floor(random() * 75);
    const tilt = TAU * random();
    const cos = Math.cos(tilt), sin = Math.sin(tilt);
    const points = Array.from({ length: count }, () => {
      const angle = TAU * random(), distance = spread * Math.sqrt(random());
      const along = Math.cos(angle) * distance, across = Math.sin(angle) * distance * .48;
      return [cos * along - sin * across, sin * along + cos * across];
    });
    const bearing = Math.atan2(y - cy, x - cx);
    const twist = (random() - .5) * .65;
    const dots = points.map(([dx, dy]) => {
      const angle = bearing + twist + (random() - .5) * 1.8;
      const depth = .55 + .42 * random();
      return {
        dx, dy, target: null, tx: Math.cos(angle) * depth, ty: Math.sin(angle) * depth,
        start: 2.4 + random() * 1.12, duration: .85 + random() * .95,
        lastX: 0, lastY: 0,
        arc: twist * .8 + (random() - .5) * .29, phase: TAU * random(),
      };
    });
    pieces.push({ x, y, age, distance, bearing, twist, dots, color: random() < .28 ? '#ffbcac' : '#b3ceff' });
  }

  function draw(dt, progress, stress, swarm) {
    if (!width) resize();
    if (!width || !height || !radius) return 0;
    const growing = progress < 1;
    const activity = Math.max(growing ? 1 : 0, stress);
    pull += ((growing ? 1 : .38) + stress * 2.7 - pull) * (1 - Math.exp(-dt * 3));
    const wanted = Math.ceil(capacity * (.36 + .64 * activity + .54 * stress));
    if (!pieces.length) {
      for (let i = 0; i < wanted; i++) spawn(3.6 * i / wanted);
    } else if (pieces.length < wanted && random() < dt * pull * capacity * .44) spawn(0);

    ctx.clearRect(0, 0, width, height);
    ctx.save();
    ctx.beginPath();
    ctx.rect(0, 0, width, height);
    ctx.clip('evenodd');
    let landed = 0;
    const surface = radius * bulk * (.3 + .7 * progress);
    for (let i = pieces.length - 1; i >= 0; i--) {
      const piece = pieces[i];
      const before = piece.age;
      piece.age += dt * pull;
      const travel = Math.min(1, piece.age / 2.4);
      const direction = piece.bearing + travel * piece.twist;
      const distance = piece.distance + (surface * 1.34 - piece.distance) * travel * .74;
      piece.x = cx + Math.cos(direction) * distance;
      piece.y = cy + Math.sin(direction) * distance;
      const gather = Math.min(1, piece.age / .84);
      const scatter = (1 - gather) ** 3 * 42;
      ctx.fillStyle = piece.color;
      ctx.strokeStyle = piece.color;
      ctx.lineWidth = 1;
      for (const dot of piece.dots) {
        // A flinch draws existing pieces in sooner. Linger briefly before
        // releasing the first sparks so the body has time to recoil.
        if (swarm.shock > .45 && before < dot.start && dot.start > before + 1.2) {
          dot.start = before + .21 + .15 * dot.phase;
        }
        const start = dot.start;
        if (piece.age >= start + dot.duration) {
          if (before < start + dot.duration) {
            if (dot.target) swarm.land(dot.target);
            dot.target = null;
            landed++;
          }
          continue;
        }
        const u = Math.max(0, (piece.age - start) / dot.duration);
        // Each departing dot chooses one specific moving home. A new swipe
        // cannot redirect a fragment already on its way to an older injury.
        if (u > 0 && before <= start && stress > 0) dot.target = swarm.claim();
        const drift = dot.phase + piece.age;
        const x = piece.x + dot.dx + Math.cos(drift) * (scatter + .35);
        const y = piece.y + dot.dy + Math.sin(drift) * (scatter + .35);
        const dx = cx + (dot.target ? dot.target.homeX * radius : dot.tx * surface) - x;
        const dy = cy + (dot.target ? dot.target.homeY * radius : dot.ty * surface) - y;
        const arc = Math.sin(u * Math.PI) * dot.arc;
        const fade = gather * (.22 + .31 * activity + u * .38) * (.83 + .17 * Math.cos(drift * 2));
        const size = 1.18 + u * (dot.target ? 1.13 : .45);
        const f = u*u*(2 - u);
        const px = x + dx * f - dy * arc, py = y + dy * f + dx * arc;
        if (dot.target && dot.lastX) {
          // Short, fading traces make the direction of regeneration visible.
          ctx.globalAlpha = .34 * Math.sin(Math.PI * u);
          ctx.beginPath();
          ctx.moveTo(dot.lastX, dot.lastY);
          ctx.lineTo(px, py);
          ctx.stroke();
        }
        ctx.globalAlpha = dot.target ? Math.min(1, fade + .28) : fade;
        ctx.fillRect(px - size/2, py - size/2, size, size);
        dot.lastX = px;
        dot.lastY = py;
      }
      if (piece.age >= 5.37) pieces.splice(i, 1);
    }
    ctx.restore();
    return landed;
  }

  const observer = new ResizeObserver(resize);
  for (const el of [auraCanvas, orbCanvas]) observer.observe(el);
  return {
    draw,
    followCenter(x, y, scale) { cx = x; cy = y; bulk = scale; },
    destroy() {
      observer.disconnect();
      ctx.clearRect(0, 0, width, height);
      pieces.length = 0;
    },
  };
}
