const GAMES = [
  {
    id: 'labirin-mimir',
    title: 'LabirinMimir',
    subtitle: 'Full VR Survival Maze',
    genreTag: 'SURVIVAL HORROR • FULL VR MAZE',
    badge: 'FULL VR • LABYRINTH',
    url: './LabirinMimir/index.html',
    cover: './LabirinMimir/docs_capture/03_maze_fuse_collected.png',
    description:
      'Game horor survival labirin 3D & WebXR berbasis Center-Cursor Gaze. Kumpulkan 3 Fuse untuk membuka Exit Gate sambil menghindari atau melumpuhkan entitas Chimera dengan senjata acak.',
    features: [
      'Hybrid Gaze Navigation: look-down JALAN/STOP atau tatap Waypoint hijau untuk meluncur',
      '3 Mystery Drops acak: AK-47 (auto-fire), Panci (BONK knockback + stun), & Lentera Biru',
      'WebXR Headset & Stereo Split-Screen Mode (siap untuk VR Box / Cardboard)',
      'BFS Corridor AI, filter VHS retro, dan Audio 3-Channel Prioritas (scare > chase > bgm)',
    ],
    badges: ['WebXR & Stereo', 'Center-Gaze Only', '3 Fuse + Exit Gate', 'Chimera BFS AI'],
    screenshots: [
      { src: './LabirinMimir/docs_capture/01_landing_entry.png', label: 'Landing Entry VR' },
      { src: './LabirinMimir/docs_capture/02_lobby_3d_mono.png', label: 'Lobby 3D Spatial Menu' },
      { src: './LabirinMimir/docs_capture/03_maze_fuse_collected.png', label: 'Koridor Labirin & Fuse' },
      { src: './LabirinMimir/docs_capture/04_ak47_firing_chimera.png', label: 'AK-47 Auto-Fire vs Chimera' },
      { src: './LabirinMimir/docs_capture/05_panci_bonk_chimera.png', label: 'Panci BONK Stun' },
      { src: './LabirinMimir/docs_capture/06_lantern_throw_chimera.png', label: 'Lentera Biru Stun' },
      { src: './LabirinMimir/docs_capture/07_exit_gate_unlocked.png', label: 'Exit Gate Terbuka' },
      { src: './LabirinMimir/docs_capture/08_win_screen_3d.png', label: 'Layar Menang 3D' },
    ],
  },
  {
    id: 'barista-vr',
    title: '2026 Barista Simulator',
    subtitle: 'Specialty Coffee 3D & WebXR',
    genreTag: 'SIMULATION • FIRST-PERSON 3D & WEBXR',
    badge: 'WEBXR • COFFEE CRAFT',
    url: './espresso/dist/index.html',
    cover: './espresso/showcase-capture/shot-03-brewing-dirty86.png',
    description:
      'Simulator barista 3D & WebXR dengan single-reticle craft, ekstraksi espresso 9-bar, mikrofoam & 3D Bear Foam Sculpture, 5 menu Showcase 2026, serta mode Free-Play Sandbox.',
    features: [
      'Showcase Career 5 minuman signature: -86°C Dirty Espresso, Sea-Salt Cold Foam Americano, Bear Foam Cappuccino, Dubai Pistachio Latte, Jiggly Pudding Mocha',
      'Free-Play Sandbox dengan 3 resep bonus: Espresso Tonic Citrus, Tiramisu Mascarpone, Royal Purple Ube Latte',
      'Freehand 512×512 Foam Art Etching, Cocoa Stencil, & Smart Tool Swap',
      'Adaptive Glass Transmission Shader + Audio ASMR Prosedural',
    ],
    badges: ['WebXR & Desktop', '5 Showcase Drinks', 'Foam Art Etching', 'Free-Play Sandbox'],
    screenshots: [
      { src: './espresso/showcase-capture/shot-01-start-menu.png', label: 'Start Menu Barista' },
      { src: './espresso/showcase-capture/shot-02-kasir-pos.png', label: 'Kasir & Tablet POS' },
      { src: './espresso/showcase-capture/shot-03-brewing-dirty86.png', label: 'Brewing -86°C Dirty Espresso' },
      { src: './espresso/showcase-capture/shot-05-aerocano-foam.png', label: 'Sea-Salt Cold Foam Americano' },
      { src: './espresso/showcase-capture/shot-07-bear-cappuccino-art.png', label: '3D Bear Foam Sculpture & Etching' },
      { src: './espresso/showcase-capture/shot-09-dubai-pistachio.png', label: 'Dubai Pistachio Latte' },
      { src: './espresso/showcase-capture/shot-10-pudding-mocha.png', label: 'Jiggly Pudding Mocha' },
      { src: './espresso/showcase-capture/shot-12-showcase-orbit.png', label: 'Oak Serving Tray Orbit' },
    ],
  },
];

let activeIndex = 0;
let soundEnabled = true;
let audioCtx = null;

const carouselEl = document.getElementById('game-carousel');
const titleEl = document.getElementById('active-game-title');
const genreEl = document.getElementById('active-genre-tag');
const descEl = document.getElementById('active-game-desc');
const badgesEl = document.getElementById('active-game-badges');
const modalBackdrop = document.getElementById('modal-backdrop');
const modalKicker = document.getElementById('modal-kicker');
const modalTitle = document.getElementById('modal-title');
const modalBody = document.getElementById('modal-body');
const launchSplash = document.getElementById('launch-splash');
const launchThumb = document.getElementById('launch-thumb');
const launchTitle = document.getElementById('launch-title');

function playUiTone(kind) {
  if (!soundEnabled) return;
  try {
    if (!audioCtx) {
      const Ctx = window.AudioContext || window.webkitAudioContext;
      if (!Ctx) return;
      audioCtx = new Ctx();
    }
    if (audioCtx.state === 'suspended') {
      audioCtx.resume().catch(() => {});
    }
    const now = audioCtx.currentTime;
    const osc = audioCtx.createOscillator();
    const gain = audioCtx.createGain();

    if (kind === 'move') {
      osc.type = 'sine';
      osc.frequency.setValueAtTime(620, now);
      osc.frequency.exponentialRampToValueAtTime(840, now + 0.045);
      gain.gain.setValueAtTime(0.08, now);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.06);
      osc.connect(gain).connect(audioCtx.destination);
      osc.start(now);
      osc.stop(now + 0.065);
    } else if (kind === 'open') {
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(520, now);
      osc.frequency.exponentialRampToValueAtTime(780, now + 0.07);
      gain.gain.setValueAtTime(0.09, now);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.09);
      osc.connect(gain).connect(audioCtx.destination);
      osc.start(now);
      osc.stop(now + 0.095);
    } else if (kind === 'launch') {
      osc.type = 'sine';
      osc.frequency.setValueAtTime(480, now);
      osc.frequency.setValueAtTime(720, now + 0.06);
      osc.frequency.exponentialRampToValueAtTime(1040, now + 0.14);
      gain.gain.setValueAtTime(0.11, now);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.19);
      osc.connect(gain).connect(audioCtx.destination);
      osc.start(now);
      osc.stop(now + 0.2);
    }
  } catch {
    // Audio playback optional
  }
}

function renderCarousel() {
  carouselEl.innerHTML = '';
  GAMES.forEach((game, idx) => {
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = `game-tile${idx === activeIndex ? ' active' : ''}`;
    btn.setAttribute('role', 'option');
    btn.setAttribute('aria-selected', String(idx === activeIndex));
    btn.dataset.index = String(idx);

    btn.innerHTML = `
      <img class="tile-cover" src="${game.cover}" alt="${game.title}" loading="eager" />
      <div class="tile-scrim">
        <div class="tile-top-row">
          <span class="tile-badge">${game.badge}</span>
          <span class="tile-index">0${idx + 1}/0${GAMES.length}</span>
        </div>
        <div class="tile-bottom">
          <span class="tile-title">${game.title}</span>
          <span class="tile-subtitle">${game.subtitle}</span>
        </div>
      </div>
    `;

    btn.addEventListener('click', () => {
      if (activeIndex === idx) {
        launchActiveGame();
      } else {
        selectGame(idx);
      }
    });

    carouselEl.appendChild(btn);
  });
}

function updateActiveDetails() {
  const game = GAMES[activeIndex];
  genreEl.textContent = game.genreTag;
  titleEl.textContent = game.title;
  descEl.textContent = game.description;

  badgesEl.innerHTML = '';
  game.badges.forEach((label) => {
    const span = document.createElement('span');
    span.className = 'feature-badge';
    span.textContent = label;
    badgesEl.appendChild(span);
  });

  document.querySelectorAll('.game-tile').forEach((tile, idx) => {
    const isActive = idx === activeIndex;
    tile.classList.toggle('active', isActive);
    tile.setAttribute('aria-selected', String(isActive));
  });
}

function selectGame(idx) {
  const next = (idx + GAMES.length) % GAMES.length;
  if (next === activeIndex) return;
  activeIndex = next;
  playUiTone('move');
  updateActiveDetails();
  const activeTile = carouselEl.querySelector(`.game-tile[data-index="${activeIndex}"]`);
  activeTile?.scrollIntoView({ behavior: 'smooth', inline: 'center', block: 'nearest' });
}

function launchActiveGame() {
  const game = GAMES[activeIndex];
  playUiTone('launch');
  launchThumb.src = game.cover;
  launchThumb.alt = game.title;
  launchTitle.textContent = game.title;
  launchSplash.classList.remove('hidden');

  setTimeout(() => {
    window.location.href = game.url;
  }, 240);
}

function openModal(kicker, title, html) {
  playUiTone('open');
  modalKicker.textContent = kicker;
  modalTitle.textContent = title;
  modalBody.innerHTML = html;
  modalBackdrop.classList.remove('hidden');
}

function closeModal() {
  if (modalBackdrop.classList.contains('hidden')) return;
  playUiTone('move');
  modalBackdrop.classList.add('hidden');
}

function openGameDetailsModal() {
  const game = GAMES[activeIndex];
  const featureItems = game.features.map((f) => `<li>${f}</li>`).join('');
  const galleryItems = game.screenshots
    .map(
      (shot) => `
      <div class="gallery-item">
        <img src="${shot.src}" alt="${shot.label}" loading="lazy" />
        <div class="gallery-caption">${shot.label}</div>
      </div>`
    )
    .join('');

  openModal(
    game.genreTag,
    game.title,
    `
      <div>
        <h3 class="modal-section-title">Fitur Utama</h3>
        <ul class="feature-list">${featureItems}</ul>
      </div>
      <div>
        <h3 class="modal-section-title">Galeri Screenshot</h3>
        <div class="gallery-grid">${galleryItems}</div>
      </div>
    `
  );
}

function openAlbumModal() {
  const allShots = GAMES.flatMap((g) =>
    g.screenshots.slice(0, 4).map((s) => ({ ...s, game: g.title }))
  );
  const items = allShots
    .map(
      (shot) => `
      <div class="gallery-item">
        <img src="${shot.src}" alt="${shot.game} - ${shot.label}" loading="lazy" />
        <div class="gallery-caption">${shot.game} · ${shot.label}</div>
      </div>`
    )
    .join('');

  openModal(
    'NINTENDO ALBUM',
    'Screenshot Capture Kedua Game',
    `<div class="gallery-grid">${items}</div>`
  );
}

function openControlsModal() {
  openModal(
    'CONTROLLERS & WEBXR',
    'Panduan Kontrol & Mode VR',
    `
      <div class="controls-grid">
        <div class="control-box">
          <h3>LabirinMimir</h3>
          <ul>
            <li><strong>Headset WebXR:</strong> Klik <em>MASUK FULL VR</em> dan arahkan Center Cursor (tatapan tengah) untuk jalan, ambil Fuse, &amp; pakai senjata.</li>
            <li><strong>VR Box / Mobile:</strong> Aktifkan <em>STEREO: ON</em> atau layar penuh + giroskop.</li>
            <li><strong>Desktop:</strong> Drag mouse / panah untuk melihat, tatap cincin bawah kaki <em>JALAN / STOP</em>, atau pakai WASD.</li>
          </ul>
        </div>
        <div class="control-box">
          <h3>2026 Barista Simulator</h3>
          <ul>
            <li><strong>Interaksi:</strong> Tatap target 0.45s (Auto-Dwell), Left Click, Space, atau VR Trigger.</li>
            <li><strong>Navigasi Bar:</strong> WASD, tombol angka <code>1–4</code> (Grinder, Espresso, Cold-bar, Serving), atau L-Stick VR.</li>
            <li><strong>Shortcut:</strong> <code>R</code> kembalikan alat, <code>C</code> ubah warna reticle, <code>H</code> toggle HUD bawah.</li>
          </ul>
        </div>
      </div>
    `
  );
}

function toggleTheme() {
  const html = document.documentElement;
  const next = html.getAttribute('data-theme') === 'dark' ? 'light' : 'dark';
  html.setAttribute('data-theme', next);
  localStorage.setItem('vr-hub-theme', next);
  document.getElementById('dock-theme-label').textContent =
    next === 'dark' ? 'Basic Black' : 'Basic White';
  playUiTone('open');
}

function toggleSound() {
  soundEnabled = !soundEnabled;
  document.getElementById('sound-icon-on').classList.toggle('hidden', !soundEnabled);
  document.getElementById('sound-icon-off').classList.toggle('hidden', soundEnabled);
  document.getElementById('dock-sound-label').textContent = soundEnabled
    ? 'Suara: ON'
    : 'Suara: OFF';
  if (soundEnabled) playUiTone('open');
}

function updateClock() {
  const now = new Date();
  const hh = String(now.getHours()).padStart(2, '0');
  const mm = String(now.getMinutes()).padStart(2, '0');
  document.getElementById('clock-display').textContent = `${hh}:${mm}`;
}

async function detectCapabilities() {
  const pill = document.getElementById('xr-status-pill');
  const txt = document.getElementById('xr-status-text');

  if (navigator.xr && typeof navigator.xr.isSessionSupported === 'function') {
    try {
      const ok = await navigator.xr.isSessionSupported('immersive-vr');
      txt.textContent = ok ? 'WebXR Ready' : 'Desktop / Stereo';
      pill.classList.toggle('xr-no', !ok);
    } catch {
      txt.textContent = 'Desktop / Stereo';
      pill.classList.add('xr-no');
    }
  } else {
    txt.textContent = 'Desktop / Stereo';
    pill.classList.add('xr-no');
  }

  if (typeof navigator.getBattery === 'function') {
    try {
      const batt = await navigator.getBattery();
      const applyBattery = () => {
        const pct = Math.round(batt.level * 100);
        document.getElementById('battery-pct').textContent = `${pct}%`;
        document.getElementById('battery-fill').style.width = `${pct}%`;
      };
      applyBattery();
      batt.addEventListener('levelchange', applyBattery);
    } catch {
      // Keep default 100%
    }
  }
}

// Optional Gamepad API polling for Switch-like controller navigation
let lastPadInput = 0;
function pollGamepad() {
  const pads = navigator.getGamepads ? navigator.getGamepads() : [];
  const pad = Array.from(pads).find(Boolean);
  const padPill = document.getElementById('gamepad-status-pill');
  padPill.classList.toggle('hidden', !pad);

  if (pad && performance.now() - lastPadInput > 220) {
    const axisX = pad.axes[0] || 0;
    const dLeft = pad.buttons[14]?.pressed;
    const dRight = pad.buttons[15]?.pressed;
    const btnA = pad.buttons[0]?.pressed;
    const btnB = pad.buttons[1]?.pressed;
    const btnX = pad.buttons[2]?.pressed;
    const btnY = pad.buttons[3]?.pressed;

    if (axisX < -0.55 || dLeft) {
      selectGame(activeIndex - 1);
      lastPadInput = performance.now();
    } else if (axisX > 0.55 || dRight) {
      selectGame(activeIndex + 1);
      lastPadInput = performance.now();
    } else if (btnA) {
      if (modalBackdrop.classList.contains('hidden')) launchActiveGame();
      lastPadInput = performance.now();
    } else if (btnB) {
      closeModal();
      lastPadInput = performance.now();
    } else if (btnX) {
      openGameDetailsModal();
      lastPadInput = performance.now();
    } else if (btnY) {
      toggleTheme();
      lastPadInput = performance.now();
    }
  }
  requestAnimationFrame(pollGamepad);
}

// Event wiring
document.getElementById('nav-prev').addEventListener('click', () => selectGame(activeIndex - 1));
document.getElementById('nav-next').addEventListener('click', () => selectGame(activeIndex + 1));
document.getElementById('btn-launch').addEventListener('click', launchActiveGame);
document.getElementById('btn-details').addEventListener('click', openGameDetailsModal);
document.getElementById('dock-album').addEventListener('click', openAlbumModal);
document.getElementById('dock-controls').addEventListener('click', openControlsModal);
document.getElementById('dock-sound').addEventListener('click', toggleSound);
document.getElementById('dock-theme').addEventListener('click', toggleTheme);
document.getElementById('modal-close').addEventListener('click', closeModal);

modalBackdrop.addEventListener('click', (e) => {
  if (e.target === modalBackdrop) closeModal();
});

document.querySelectorAll('.legend-btn').forEach((btn) => {
  btn.addEventListener('click', () => {
    const action = btn.dataset.action;
    if (action === 'theme') toggleTheme();
    if (action === 'details') openGameDetailsModal();
    if (action === 'launch') launchActiveGame();
  });
});

window.addEventListener('keydown', (e) => {
  if (!modalBackdrop.classList.contains('hidden')) {
    if (e.key === 'Escape' || e.key.toLowerCase() === 'b') closeModal();
    return;
  }
  if (e.key === 'ArrowLeft' || e.key.toLowerCase() === 'a') {
    selectGame(activeIndex - 1);
  } else if (e.key === 'ArrowRight' || e.key.toLowerCase() === 'd') {
    selectGame(activeIndex + 1);
  } else if (e.key === 'Enter' || e.key === ' ') {
    e.preventDefault();
    launchActiveGame();
  } else if (e.key.toLowerCase() === 'x' || e.key.toLowerCase() === 'i') {
    openGameDetailsModal();
  } else if (e.key.toLowerCase() === 'y' || e.key.toLowerCase() === 't') {
    toggleTheme();
  } else if (e.key.toLowerCase() === 'm') {
    toggleSound();
  }
});

// Init
const savedTheme = localStorage.getItem('vr-hub-theme');
if (savedTheme === 'light' || savedTheme === 'dark') {
  document.documentElement.setAttribute('data-theme', savedTheme);
  document.getElementById('dock-theme-label').textContent =
    savedTheme === 'dark' ? 'Basic Black' : 'Basic White';
}

renderCarousel();
updateActiveDetails();
updateClock();
setInterval(updateClock, 1000);
detectCapabilities();
requestAnimationFrame(pollGamepad);
