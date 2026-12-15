// The hero and its surrounding glyphs share one clock. Only particles that
// finish a flight on this frame count toward growing or repairing the weave.
const TAU = Math.PI * 2;
const fragments = {
  en: ['clause', 'source', 'query', 'index', 'evidence', 'page 7', 'when?', 'score'],
  fr: ['clause', 'source', 'requête', 'index', 'preuve', 'page 7', 'quand ?', 'score'],
};
const symbols = ['⟨0.5, 0.2⟩', '§ 4.2', '∑', '[0.82]', '0.948', 'x ∈ V', '10⁻³', 'f(x)', '#104', '→', '0.613'];

export function createAura(auraCanvas, orbCanvas) {
  const ctx = auraCanvas.getContext('2d');
  const sample = document.createElement('canvas').getContext('2d', { willReadFrequently: true });
  const shapes = new Map();
  const pieces = [];
  let seed = 723, width, height, cx, cy, radius, capacity, language, pull = 1;
  const random = () => {
    seed = (Math.imul(1664525, seed) + 1013904223) >>> 0;
    return seed / 4294967296;
  };

  // Cache a sparse point cloud for each string, sampled at triple resolution.
  function glyph(text) {
    if (shapes.has(text)) return shapes.get(text);
    const points = [];
    sample.canvas.width = 270;
    sample.canvas.height = 66;
    sample.font = 'italic 48px "Times New Roman", serif';
    sample.textAlign = 'center';
    sample.textBaseline = 'middle';
    sample.fillText(text, 135, 33);
    const { data } = sample.getImageData(0, 0, 270, 66);
    for (let y = 1; y < 66; y += 4) {
      for (let x = 1; x < 270; x += 4) {
        if (data[(270 * y + x) * 4 + 3] > 70) points.push([(x - 135) / 3, (y - 33) / 3]);
      }
    }
    shapes.set(text, points);
    return points;
  }

  function resize() {
    const bounds = auraCanvas.getBoundingClientRect();
    const orb = orbCanvas.getBoundingClientRect();
    width = bounds.width;
    height = bounds.height;
    cx = orb.left - bounds.left + orb.width / 2;
    cy = orb.top - bounds.top + orb.height / 2;
    radius = orb.width * .365;
    const scale = Math.min(2, window.devicePixelRatio);
    auraCanvas.width = Math.round(width * scale);
    auraCanvas.height = Math.round(height * scale);
    ctx.setTransform(scale, 0, 0, scale, 0, 0);
    capacity = Math.max(6, Math.min(19, Math.round(width * height / 65000)));
    language = document.documentElement.lang;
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
    const words = random() < .5 ? fragments[language] || fragments.en : symbols;
    const points = glyph(words[Math.floor(random() * words.length)]);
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
    if (!width || language !== document.documentElement.lang) resize();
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
    const surface = radius * (.3 + .7 * progress);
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
    destroy() {
      observer.disconnect();
      ctx.clearRect(0, 0, width, height);
      pieces.length = 0;
      shapes.clear();
    },
  };
}
