// =====================
// SPACE SYSTEMS LAB — JS
// =====================

// Mobile nav toggle
function toggleMenu() {
  const navLinks = document.querySelector('.nav-links');
  navLinks.classList.toggle('open');
}

// Close nav when a link is clicked (mobile)
document.querySelectorAll('.nav-links a').forEach(link => {
  link.addEventListener('click', () => {
    document.querySelector('.nav-links').classList.remove('open');
  });
});

// Workshop form handler
function handleFormSubmit(e) {
  e.preventDefault();
  const msg = document.getElementById('form-message');
  msg.textContent = '✓ You\'re registered! We\'ll send details to your email.';
  msg.style.display = 'block';
  e.target.reset();
  // In Phase 3, you'll replace this with a real form service (Formspree or Google Forms)
}

// Fade-in on scroll with crisp sibling stagger
const observer = new IntersectionObserver((entries) => {
  entries.forEach(entry => {
    if (entry.isIntersecting) {
      entry.target.classList.add('visible');
      observer.unobserve(entry.target);
    }
  });
}, { threshold: 0.1 });

document.querySelectorAll('.card, .module-card, .module-detail-card, .resource-card, .session-card, .feedback-card, .metric-box, .big-metric').forEach((el, idx) => {
  el.classList.add('fade-in');
  el.style.transitionDelay = `${(idx % 4) * 55}ms`;
  observer.observe(el);
});

// =====================
// INTERACTIVE KEPLERIAN ORBITAL PROPAGATOR (Homepage Hero)
// =====================
(function initOrbitCanvas() {
  const canvas = document.getElementById('orbit-canvas');
  if (!canvas) return;

  const ctx = canvas.getContext('2d');
  const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;

  const COLORS = {
    bg: '#0f1318',
    grid: '#1f2937',
    muted: '#64748b',
    text: '#e2e8f0',
    accent: '#00d4aa',
    accent2: '#3b82f6',
    white: '#ffffff'
  };

  // Physical Earth constants for vis-viva telemetry
  const MU_EARTH_KM = 398600.4418;
  const R_EARTH_KM = 6371;

  // Orbital state (normalized to canvas scale = min(w, h))
  const orbit = {
    a: 0.285,           // semi-major axis (fraction of canvas size)
    e: 0.26,            // eccentricity
    omega: -0.48,       // argument of periapsis (rad)
    nu: 0.65,           // true anomaly (rad)
    targetA: 0.285,
    targetE: 0.26,
    targetOmega: -0.48,
    burnFrames: 0
  };

  const trail = [];
  const MAX_TRAIL = 90;
  let width = 0;
  let height = 0;
  let pointer = { x: 0, y: 0, active: false };
  let lastTime = performance.now();

  function resize() {
    const rect = canvas.getBoundingClientRect();
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    width = rect.width;
    height = rect.height;
    canvas.width = Math.round(width * dpr);
    canvas.height = Math.round(height * dpr);
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  }

  resize();
  window.addEventListener('resize', resize);

  // Click anywhere inside the viewport to execute a controlled Δv orbital maneuver
  canvas.addEventListener('click', (ev) => {
    const rect = canvas.getBoundingClientRect();
    const mx = ev.clientX - rect.left;
    const my = ev.clientY - rect.top;
    const cx = width / 2;
    const cy = height / 2;
    const scale = Math.min(width, height);

    const dx = mx - cx;
    const dy = my - cy;
    const distNorm = Math.hypot(dx, dy) / scale;
    const angle = Math.atan2(dy, dx);

    // Map click distance & angle to safe, non-intersecting orbital elements
    const clampedR = Math.max(0.20, Math.min(0.39, distNorm));
    const newE = Math.max(0.03, Math.min(0.46, Math.abs(clampedR - 0.25) * 2.4 + 0.08));
    const maxA = 0.42 / (1 + newE);
    const minA = 0.16 / (1 - newE);
    const newA = Math.max(minA, Math.min(maxA, clampedR * 0.92));

    orbit.targetA = newA;
    orbit.targetE = newE;
    orbit.targetOmega = angle + Math.PI; // place apogee toward click point
    orbit.burnFrames = 38;
  });

  canvas.addEventListener('mousemove', (ev) => {
    const rect = canvas.getBoundingClientRect();
    pointer.x = ev.clientX - rect.left;
    pointer.y = ev.clientY - rect.top;
    pointer.active = true;
  });

  canvas.addEventListener('mouseleave', () => {
    pointer.active = false;
  });

  function drawArrow(x1, y1, x2, y2, color) {
    const angle = Math.atan2(y2 - y1, x2 - x1);
    const head = 6;
    ctx.strokeStyle = color;
    ctx.fillStyle = color;
    ctx.lineWidth = 1.25;
    ctx.beginPath();
    ctx.moveTo(x1, y1);
    ctx.lineTo(x2, y2);
    ctx.stroke();

    ctx.beginPath();
    ctx.moveTo(x2, y2);
    ctx.lineTo(x2 - head * Math.cos(angle - 0.45), y2 - head * Math.sin(angle - 0.45));
    ctx.lineTo(x2 - head * Math.cos(angle + 0.45), y2 - head * Math.sin(angle + 0.45));
    ctx.closePath();
    ctx.fill();
  }

  function render(now) {
    const dt = Math.min((now - lastTime) / 1000, 0.05);
    lastTime = now;

    const cx = width / 2;
    const cy = height / 2;
    const scale = Math.min(width, height);
    const rEarthPx = scale * 0.105;
    const kmPerPx = R_EARTH_KM / rEarthPx;

    // Smoothly interpolate toward target orbital elements after a Δv maneuver
    if (!reducedMotion) {
      const lerp = 1 - Math.exp(-3.2 * dt);
      orbit.a += (orbit.targetA - orbit.a) * lerp;
      orbit.e += (orbit.targetE - orbit.e) * lerp;
      // Shortest angular path for argument of periapsis
      let dOmega = orbit.targetOmega - orbit.omega;
      while (dOmega > Math.PI) dOmega -= Math.PI * 2;
      while (dOmega < -Math.PI) dOmega += Math.PI * 2;
      orbit.omega += dOmega * lerp;

      // Kepler's 2nd Law propagation: dν/dt = h / r^2
      const pNorm = orbit.a * (1 - orbit.e * orbit.e);
      const rNorm = pNorm / (1 + orbit.e * Math.cos(orbit.nu));
      const muSim = 0.0175;
      const hSim = Math.sqrt(muSim * pNorm);
      orbit.nu = (orbit.nu + (hSim / (rNorm * rNorm)) * dt) % (Math.PI * 2);

      if (orbit.burnFrames > 0) orbit.burnFrames--;
    }

    const aPx = orbit.a * scale;
    const pPx = aPx * (1 - orbit.e * orbit.e);
    const rPx = pPx / (1 + orbit.e * Math.cos(orbit.nu));
    const theta = orbit.nu + orbit.omega;

    const satX = cx + rPx * Math.cos(theta);
    const satY = cy + rPx * Math.sin(theta);

    if (!reducedMotion) {
      trail.push({ x: satX, y: satY });
      if (trail.length > MAX_TRAIL) trail.shift();
    }

    // Clear viewport
    ctx.fillStyle = COLORS.bg;
    ctx.fillRect(0, 0, width, height);

    // 1. Polar reference reticle & crosshairs
    ctx.strokeStyle = COLORS.grid;
    ctx.lineWidth = 1;

    ctx.beginPath();
    ctx.moveTo(16, cy);
    ctx.lineTo(width - 16, cy);
    ctx.moveTo(cx, 28);
    ctx.lineTo(cx, height - 28);
    ctx.stroke();

    ctx.setLineDash([2, 4]);
    [0.21, 0.33, 0.44].forEach(frac => {
      ctx.beginPath();
      ctx.arc(cx, cy, scale * frac, 0, Math.PI * 2);
      ctx.stroke();
    });
    ctx.setLineDash([]);

    // Degree tick marks on outer reference circle
    const outerR = scale * 0.44;
    for (let deg = 0; deg < 360; deg += 30) {
      const rad = (deg * Math.PI) / 180;
      const inner = deg % 90 === 0 ? outerR - 6 : outerR - 3;
      ctx.beginPath();
      ctx.moveTo(cx + inner * Math.cos(rad), cy + inner * Math.sin(rad));
      ctx.lineTo(cx + outerR * Math.cos(rad), cy + outerR * Math.sin(rad));
      ctx.stroke();
    }

    // 2. Analytical Keplerian orbit ellipse
    ctx.strokeStyle = 'rgba(0, 212, 170, 0.32)';
    ctx.lineWidth = 1;
    ctx.beginPath();
    const steps = 120;
    for (let i = 0; i <= steps; i++) {
      const aNu = (i / steps) * Math.PI * 2;
      const rr = pPx / (1 + orbit.e * Math.cos(aNu));
      const xx = cx + rr * Math.cos(aNu + orbit.omega);
      const yy = cy + rr * Math.sin(aNu + orbit.omega);
      if (i === 0) ctx.moveTo(xx, yy);
      else ctx.lineTo(xx, yy);
    }
    ctx.closePath();
    ctx.stroke();

    // 3. Perigee (PE) & Apogee (AP) markers
    const rPe = aPx * (1 - orbit.e);
    const rAp = aPx * (1 + orbit.e);
    const peX = cx + rPe * Math.cos(orbit.omega);
    const peY = cy + rPe * Math.sin(orbit.omega);
    const apX = cx - rAp * Math.cos(orbit.omega);
    const apY = cy - rAp * Math.sin(orbit.omega);

    // Line of apsides
    ctx.strokeStyle = 'rgba(100, 116, 139, 0.25)';
    ctx.setLineDash([3, 3]);
    ctx.beginPath();
    ctx.moveTo(peX, peY);
    ctx.lineTo(apX, apY);
    ctx.stroke();
    ctx.setLineDash([]);

    ctx.font = '9px "Space Mono", monospace';
    ctx.fillStyle = COLORS.muted;
    ctx.fillRect(peX - 2, peY - 2, 4, 4);
    ctx.fillText('PE', peX + 6, peY + 3);
    ctx.fillRect(apX - 2, apY - 2, 4, 4);
    ctx.fillText('AP', apX + 6, apY + 3);

    // 4. Trajectory trail
    if (trail.length > 1) {
      for (let i = 1; i < trail.length; i++) {
        const alpha = (i / trail.length) * 0.75;
        ctx.strokeStyle = `rgba(0, 212, 170, ${alpha.toFixed(3)})`;
        ctx.lineWidth = 1.5;
        ctx.beginPath();
        ctx.moveTo(trail[i - 1].x, trail[i - 1].y);
        ctx.lineTo(trail[i].x, trail[i].y);
        ctx.stroke();
      }
    }

    // 5. Central body (Earth wireframe)
    ctx.fillStyle = '#090c10';
    ctx.strokeStyle = COLORS.accent2;
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.arc(cx, cy, rEarthPx, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();

    // Wireframe meridians & equator
    ctx.strokeStyle = 'rgba(59, 130, 246, 0.35)';
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.ellipse(cx, cy, rEarthPx * 0.45, rEarthPx, 0, 0, Math.PI * 2);
    ctx.moveTo(cx - rEarthPx, cy);
    ctx.lineTo(cx + rEarthPx, cy);
    ctx.stroke();

    // 6. Radius vector (r)
    ctx.strokeStyle = 'rgba(226, 232, 240, 0.28)';
    ctx.setLineDash([2, 3]);
    ctx.beginPath();
    ctx.moveTo(cx, cy);
    ctx.lineTo(satX, satY);
    ctx.stroke();
    ctx.setLineDash([]);

    // 7. Instantaneous velocity tangent vector (v)
    const drDnu = (pPx * orbit.e * Math.sin(orbit.nu)) / Math.pow(1 + orbit.e * Math.cos(orbit.nu), 2);
    const ux = Math.cos(theta);
    const uy = Math.sin(theta);
    const tx = -uy;
    const ty = ux;
    const vxDir = drDnu * ux + rPx * tx;
    const vyDir = drDnu * uy + rPx * ty;
    const vMag = Math.hypot(vxDir, vyDir) || 1;
    const vLen = Math.max(22, Math.min(44, (aPx / rPx) * 28));
    drawArrow(satX, satY, satX + (vxDir / vMag) * vLen, satY + (vyDir / vMag) * vLen, COLORS.accent2);

    // 8. Nadir-pointing wireframe CubeSat
    ctx.save();
    ctx.translate(satX, satY);
    ctx.rotate(theta + Math.PI / 2);

    // Solar panels
    ctx.fillStyle = COLORS.bg;
    ctx.strokeStyle = COLORS.accent;
    ctx.lineWidth = 1.25;
    ctx.fillRect(-13, -2.5, 8, 5);
    ctx.strokeRect(-13, -2.5, 8, 5);
    ctx.fillRect(5, -2.5, 8, 5);
    ctx.strokeRect(5, -2.5, 8, 5);

    // 1U bus
    ctx.fillStyle = COLORS.white;
    ctx.fillRect(-4, -4, 8, 8);

    // Burn thruster indicator on Δv click
    if (orbit.burnFrames > 0) {
      ctx.strokeStyle = COLORS.accent;
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.arc(0, 0, 14 + (38 - orbit.burnFrames) * 0.45, 0, Math.PI * 2);
      ctx.stroke();
    }
    ctx.restore();

    // Subtle pointer target reticle
    if (pointer.active) {
      ctx.strokeStyle = 'rgba(100, 116, 139, 0.4)';
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.moveTo(pointer.x - 6, pointer.y);
      ctx.lineTo(pointer.x + 6, pointer.y);
      ctx.moveTo(pointer.x, pointer.y - 6);
      ctx.lineTo(pointer.x, pointer.y + 6);
      ctx.stroke();
    }

    // 9. Exact Vis-Viva Telemetry HUD
    const rKm = rPx * kmPerPx;
    const aKm = aPx * kmPerPx;
    const altKm = Math.max(160, Math.round(rKm - R_EARTH_KM));
    const velKmS = Math.sqrt(Math.max(0.1, MU_EARTH_KM * (2 / rKm - 1 / aKm)));

    ctx.font = '10px "Space Mono", monospace';
    ctx.textBaseline = 'top';

    // Top-left label
    ctx.fillStyle = COLORS.accent;
    ctx.fillText('KEPLER-2D // LIVE', 16, 14);

    // Top-right interactive status
    ctx.textAlign = 'right';
    ctx.fillStyle = orbit.burnFrames > 0 ? COLORS.accent : COLORS.muted;
    ctx.fillText(orbit.burnFrames > 0 ? 'ΔV BURN ACTIVE' : 'CLICK FOR ΔV', width - 16, 14);

    // Bottom-left telemetry
    ctx.textAlign = 'left';
    ctx.textBaseline = 'bottom';
    ctx.fillStyle = COLORS.text;
    ctx.fillText(`ALT ${altKm} KM   VEL ${velKmS.toFixed(2)} KM/S`, 16, height - 14);

    // Bottom-right eccentricity
    ctx.textAlign = 'right';
    ctx.fillStyle = COLORS.muted;
    ctx.fillText(`ECC ${orbit.e.toFixed(3)}`, width - 16, height - 14);
    ctx.textAlign = 'left';

    if (!reducedMotion) {
      requestAnimationFrame(render);
    }
  }

  requestAnimationFrame(render);
})();
