// ==========================================
// BRAWL ARENA 2D - Pure JS + Canvas + PeerJS
// ==========================================

const ARENA_W = 1800;
const ARENA_H = 1200;
const PLAYER_RADIUS = 20;
const BUSH_REVEAL_DIST = 145;
const RESPAWN_TIME = 3.0;
const REGEN_DELAY = 3.0;
const REGEN_RATE = 18; // HP per second
const PEER_PREFIX = 'brawl-arena-2d-';

const CLASSES = {
  tirador: {
    name: 'Tirador',
    maxHp: 100,
    speed: 230,
    reloadTime: 1.05,
    bulletSpeed: 680,
    range: 560,
    damage: 28,
    pellets: 1,
    spread: 0.02,
    bulletRadius: 6,
    color: '#3b82f6',
    superChargePerHit: 25
  },
  tanque: {
    name: 'Tanque',
    maxHp: 165,
    speed: 185,
    reloadTime: 1.35,
    bulletSpeed: 500,
    range: 250,
    damage: 18,
    pellets: 5,
    spread: 0.45,
    bulletRadius: 6,
    color: '#ef4444',
    superChargePerHit: 12
  },
  veloz: {
    name: 'Veloz',
    maxHp: 80,
    speed: 290,
    reloadTime: 0.72,
    bulletSpeed: 620,
    range: 390,
    damage: 20,
    pellets: 1,
    spread: 0.06,
    bulletRadius: 5,
    color: '#10b981',
    superChargePerHit: 22
  }
};

// Symmetric Arena Map: Walls & Bushes
const WALLS = [
  // Center cross-blocks
  { x: 840, y: 540, w: 120, h: 120 },
  // Left & Right cover
  { x: 380, y: 260, w: 140, h: 50 },
  { x: 380, y: 890, w: 140, h: 50 },
  { x: 1280, y: 260, w: 140, h: 50 },
  { x: 1280, y: 890, w: 140, h: 50 },
  // Mid-lane vertical pillars
  { x: 560, y: 500, w: 45, h: 200 },
  { x: 1195, y: 500, w: 45, h: 200 },
  // Top & Bottom bunkers
  { x: 820, y: 180, w: 160, h: 45 },
  { x: 820, y: 975, w: 160, h: 45 }
];

const BUSHES = [
  { x: 240, y: 480, w: 160, h: 240 },
  { x: 1400, y: 480, w: 160, h: 240 },
  { x: 680, y: 310, w: 140, h: 120 },
  { x: 980, y: 310, w: 140, h: 120 },
  { x: 680, y: 770, w: 140, h: 120 },
  { x: 980, y: 770, w: 140, h: 120 },
  { x: 820, y: 40, w: 160, h: 100 },
  { x: 820, y: 1060, w: 160, h: 100 }
];

const SPAWN_POINTS = [
  { x: 120, y: 120 },
  { x: 1680, y: 120 },
  { x: 120, y: 1080 },
  { x: 1680, y: 1080 },
  { x: 900, y: 110 },
  { x: 900, y: 1090 },
  { x: 140, y: 600 },
  { x: 1660, y: 600 }
];

// ==========================================
// Procedural Web Audio SFX
// ==========================================
class SoundFX {
  constructor() {
    this.muted = false;
    this.ctx = null;
  }

  init() {
    if (!this.ctx) {
      const AudioCtx = window.AudioContext || window.webkitAudioContext;
      if (AudioCtx) this.ctx = new AudioCtx();
    }
    if (this.ctx && this.ctx.state === 'suspended') {
      this.ctx.resume();
    }
  }

  play(type) {
    if (this.muted || !this.ctx) return;
    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();
    osc.connect(gain);
    gain.connect(this.ctx.destination);

    if (type === 'shoot') {
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(420, now);
      osc.frequency.exponentialRampToValueAtTime(120, now + 0.09);
      gain.gain.setValueAtTime(0.14, now);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.09);
      osc.start(now);
      osc.stop(now + 0.09);
    } else if (type === 'super') {
      osc.type = 'sawtooth';
      osc.frequency.setValueAtTime(280, now);
      osc.frequency.exponentialRampToValueAtTime(760, now + 0.18);
      gain.gain.setValueAtTime(0.18, now);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.2);
      osc.start(now);
      osc.stop(now + 0.2);
    } else if (type === 'hit') {
      osc.type = 'sine';
      osc.frequency.setValueAtTime(190, now);
      osc.frequency.exponentialRampToValueAtTime(70, now + 0.07);
      gain.gain.setValueAtTime(0.15, now);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.07);
      osc.start(now);
      osc.stop(now + 0.07);
    } else if (type === 'kill') {
      osc.type = 'square';
      osc.frequency.setValueAtTime(300, now);
      osc.frequency.setValueAtTime(450, now + 0.07);
      osc.frequency.setValueAtTime(600, now + 0.14);
      gain.gain.setValueAtTime(0.14, now);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.24);
      osc.start(now);
      osc.stop(now + 0.24);
    }
  }
}

const sfx = new SoundFX();

// ==========================================
// DOM Elements
// ==========================================
const lobbyScreen = document.getElementById('lobby-screen');
const gameScreen = document.getElementById('game-screen');
const playerNameInput = document.getElementById('player-name');
const classCards = document.querySelectorAll('.class-card');
const btnPlayBots = document.getElementById('btn-play-bots');
const btnCreateRoom = document.getElementById('btn-create-room');
const btnJoinRoom = document.getElementById('btn-join-room');
const roomCodeInput = document.getElementById('room-code-input');
const lobbyStatus = document.getElementById('lobby-status');

const canvas = document.getElementById('game-canvas');
const ctx = canvas.getContext('2d');
const roomBadge = document.getElementById('room-badge');
const hudRoomCode = document.getElementById('hud-room-code');
const btnCopyCode = document.getElementById('btn-copy-code');
const scoreboardList = document.getElementById('scoreboard-list');
const btnMute = document.getElementById('btn-mute');
const btnExit = document.getElementById('btn-exit');

const hudHpText = document.getElementById('hud-hp-text');
const hudHpFill = document.getElementById('hud-hp-fill');
const hudAmmoSlots = document.querySelectorAll('#hud-ammo-slots .ammo-fill');
const hudSuperText = document.getElementById('hud-super-text');
const hudSuperFill = document.getElementById('hud-super-fill');
const respawnOverlay = document.getElementById('respawn-overlay');
const respawnTimerEl = document.getElementById('respawn-timer');

// ==========================================
// Game State
// ==========================================
let selectedClass = 'tirador';
let gameMode = 'bots'; // 'bots' | 'host' | 'client'
let running = false;
let lastTime = 0;
let myId = 'local-player';

let players = {}; // id -> player object
let bullets = []; // array of bullet objects
let particles = []; // visual hit/death particles

// Input state
const keys = {};
const mouse = { x: 0, y: 0, worldX: 0, worldY: 0 };
const camera = { x: 0, y: 0 };

// PeerJS Multiplayer
let peer = null;
let connections = {}; // peerId -> DataConnection (for host)
let hostConn = null;  // DataConnection to host (for client)
let networkTickTimer = 0;

// ==========================================
// Lobby UI Events
// ==========================================
classCards.forEach(card => {
  card.addEventListener('click', () => {
    classCards.forEach(c => c.classList.remove('selected'));
    card.classList.add('selected');
    selectedClass = card.dataset.class;
  });
});

function showLobbyStatus(msg, isError = false) {
  lobbyStatus.textContent = msg;
  lobbyStatus.classList.remove('hidden', 'error');
  if (isError) lobbyStatus.classList.add('error');
}

function getPlayerName() {
  return (playerNameInput.value || 'Jugador').trim().slice(0, 14);
}

btnPlayBots.addEventListener('click', () => {
  sfx.init();
  startBotsGame();
});

btnCreateRoom.addEventListener('click', () => {
  sfx.init();
  createMultiplayerRoom();
});

btnJoinRoom.addEventListener('click', () => {
  sfx.init();
  const code = roomCodeInput.value.trim().toUpperCase();
  if (code.length < 4) {
    showLobbyStatus('Ingresa un código de sala válido.', true);
    return;
  }
  joinMultiplayerRoom(code);
});

btnCopyCode.addEventListener('click', () => {
  navigator.clipboard?.writeText(hudRoomCode.textContent);
  btnCopyCode.textContent = '✅';
  setTimeout(() => (btnCopyCode.textContent = '📋'), 1200);
});

btnMute.addEventListener('click', () => {
  sfx.muted = !sfx.muted;
  btnMute.textContent = sfx.muted ? '🔇' : '🔊';
});

btnExit.addEventListener('click', exitToLobby);

// ==========================================
// Player & Entity Helpers
// ==========================================
function createPlayer(id, name, clsKey, isBot = false) {
  const cls = CLASSES[clsKey] || CLASSES.tirador;
  const spawn = getSafeSpawn();
  return {
    id,
    name,
    cls: clsKey,
    isBot,
    x: spawn.x,
    y: spawn.y,
    targetX: spawn.x,
    targetY: spawn.y,
    angle: 0,
    hp: cls.maxHp,
    maxHp: cls.maxHp,
    ammo: 3,
    ammoTimer: 0,
    superCharge: 0,
    alive: true,
    respawnTimer: 0,
    timeSinceCombat: REGEN_DELAY,
    revealTimer: 0,
    kills: 0,
    deaths: 0,
    botAi: isBot ? { moveAngle: Math.random() * Math.PI * 2, changeTimer: 1.5, shootCd: 0.5 } : null
  };
}

function getSafeSpawn() {
  const living = Object.values(players).filter(p => p.alive);
  if (living.length === 0) {
    return SPAWN_POINTS[Math.floor(Math.random() * SPAWN_POINTS.length)];
  }
  let best = SPAWN_POINTS[0];
  let bestDist = -1;
  for (const sp of SPAWN_POINTS) {
    let minDist = Infinity;
    for (const p of living) {
      const d = Math.hypot(sp.x - p.x, sp.y - p.y);
      if (d < minDist) minDist = d;
    }
    if (minDist > bestDist) {
      bestDist = minDist;
      best = sp;
    }
  }
  return best;
}

function circleRectCollide(cx, cy, cr, rx, ry, rw, rh) {
  const closestX = Math.max(rx, Math.min(cx, rx + rw));
  const closestY = Math.max(ry, Math.min(cy, ry + rh));
  const dx = cx - closestX;
  const dy = cy - closestY;
  return dx * dx + dy * dy < cr * cr;
}

function isInsideBush(x, y) {
  for (const b of BUSHES) {
    if (x >= b.x && x <= b.x + b.w && y >= b.y && y <= b.y + b.h) {
      return true;
    }
  }
  return false;
}

function resolveWallCollision(p) {
  p.x = Math.max(PLAYER_RADIUS, Math.min(ARENA_W - PLAYER_RADIUS, p.x));
  p.y = Math.max(PLAYER_RADIUS, Math.min(ARENA_H - PLAYER_RADIUS, p.y));

  for (const w of WALLS) {
    const closestX = Math.max(w.x, Math.min(p.x, w.x + w.w));
    const closestY = Math.max(w.y, Math.min(p.y, w.y + w.h));
    const dx = p.x - closestX;
    const dy = p.y - closestY;
    const distSq = dx * dx + dy * dy;
    if (distSq < PLAYER_RADIUS * PLAYER_RADIUS) {
      const dist = Math.sqrt(distSq) || 0.001;
      const overlap = PLAYER_RADIUS - dist;
      p.x += (dx / dist) * overlap;
      p.y += (dy / dist) * overlap;
    }
  }
}

// ==========================================
// Game Modes Initialization
// ==========================================
function startBotsGame() {
  gameMode = 'bots';
  myId = 'local-player';
  players = {};
  bullets = [];
  particles = [];

  players[myId] = createPlayer(myId, getPlayerName(), selectedClass, false);

  const botNames = ['SpikeBot', 'ColtAI', 'ShellyBot', 'MaxAI'];
  const botClasses = ['tirador', 'tanque', 'veloz'];
  for (let i = 0; i < 4; i++) {
    const bid = 'bot-' + i;
    players[bid] = createPlayer(bid, botNames[i], botClasses[i % 3], true);
  }

  roomBadge.classList.add('hidden');
  enterGameScreen();
}

function generateRoomCode() {
  const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  let code = '';
  for (let i = 0; i < 5; i++) {
    code += chars[Math.floor(Math.random() * chars.length)];
  }
  return code;
}

function createMultiplayerRoom() {
  if (typeof Peer === 'undefined') {
    showLobbyStatus('Error: PeerJS no pudo cargarse. Verifica tu conexión.', true);
    return;
  }
  const code = generateRoomCode();
  showLobbyStatus(`Creando sala ${code}...`);

  peer = new Peer(PEER_PREFIX + code);
  peer.on('open', () => {
    gameMode = 'host';
    myId = peer.id;
    players = {};
    bullets = [];
    particles = [];
    connections = {};

    players[myId] = createPlayer(myId, getPlayerName(), selectedClass, false);
    hudRoomCode.textContent = code;
    roomBadge.classList.remove('hidden');
    enterGameScreen();
  });

  peer.on('connection', conn => {
    conn.on('open', () => {
      connections[conn.peer] = conn;
    });
    conn.on('data', data => {
      handleHostData(conn.peer, data);
    });
    conn.on('close', () => {
      delete connections[conn.peer];
      delete players[conn.peer];
    });
  });

  peer.on('error', err => {
    showLobbyStatus('Error de red: ' + err.type, true);
  });
}

function joinMultiplayerRoom(code) {
  if (typeof Peer === 'undefined') {
    showLobbyStatus('Error: PeerJS no pudo cargarse.', true);
    return;
  }
  showLobbyStatus(`Conectando a sala ${code}...`);
  peer = new Peer();

  peer.on('open', () => {
    myId = peer.id;
    hostConn = peer.connect(PEER_PREFIX + code, { reliable: false });

    hostConn.on('open', () => {
      gameMode = 'client';
      players = {};
      bullets = [];
      particles = [];
      hostConn.send({
        type: 'join',
        name: getPlayerName(),
        cls: selectedClass
      });
      hudRoomCode.textContent = code;
      roomBadge.classList.remove('hidden');
      enterGameScreen();
    });

    hostConn.on('data', data => {
      if (data.type === 'state') {
        applySnapshot(data);
      } else if (data.type === 'sfx') {
        sfx.play(data.sound);
      }
    });

    hostConn.on('close', () => {
      alert('Se perdió la conexión con el anfitrión.');
      exitToLobby();
    });
  });

  peer.on('error', () => {
    showLobbyStatus(`No se encontró la sala "${code}".`, true);
  });
}

function enterGameScreen() {
  lobbyStatus.classList.add('hidden');
  lobbyScreen.classList.remove('active');
  gameScreen.classList.add('active');
  resizeCanvas();
  running = true;
  lastTime = performance.now();
  requestAnimationFrame(gameLoop);
}

function exitToLobby() {
  running = false;
  if (peer) {
    peer.destroy();
    peer = null;
  }
  connections = {};
  hostConn = null;
  gameScreen.classList.remove('active');
  lobbyScreen.classList.add('active');
}

// ==========================================
// Networking (Host & Client)
// ==========================================
function handleHostData(peerId, data) {
  if (data.type === 'join') {
    players[peerId] = createPlayer(peerId, data.name, data.cls, false);
  } else if (data.type === 'input' && players[peerId]) {
    const p = players[peerId];
    p.remoteInput = data.keys;
    p.angle = data.angle;
    if (data.shoot) fireWeapon(p, false);
    if (data.super) fireWeapon(p, true);
  }
}

function broadcastState() {
  const packedPlayers = {};
  for (const id in players) {
    const p = players[id];
    packedPlayers[id] = {
      id: p.id,
      name: p.name,
      cls: p.cls,
      x: Math.round(p.x),
      y: Math.round(p.y),
      angle: Number(p.angle.toFixed(2)),
      hp: Math.round(p.hp),
      maxHp: p.maxHp,
      ammo: Number(p.ammo.toFixed(2)),
      superCharge: Math.round(p.superCharge),
      alive: p.alive,
      respawnTimer: Number(p.respawnTimer.toFixed(1)),
      revealTimer: Number(p.revealTimer.toFixed(2)),
      kills: p.kills,
      deaths: p.deaths
    };
  }
  const packedBullets = bullets.map(b => ({
    x: Math.round(b.x),
    y: Math.round(b.y),
    color: b.color,
    r: b.r
  }));

  const payload = { type: 'state', players: packedPlayers, bullets: packedBullets };
  for (const id in connections) {
    if (connections[id].open) {
      connections[id].send(payload);
    }
  }
}

function applySnapshot(data) {
  // Update or add players with smooth interpolation targets
  for (const id in data.players) {
    const sp = data.players[id];
    if (!players[id]) {
      players[id] = { ...sp, targetX: sp.x, targetY: sp.y };
    } else {
      const lp = players[id];
      lp.targetX = sp.x;
      lp.targetY = sp.y;
      if (id !== myId) lp.angle = sp.angle;
      lp.hp = sp.hp;
      lp.maxHp = sp.maxHp;
      lp.ammo = sp.ammo;
      lp.superCharge = sp.superCharge;
      lp.alive = sp.alive;
      lp.respawnTimer = sp.respawnTimer;
      lp.revealTimer = sp.revealTimer;
      lp.kills = sp.kills;
      lp.deaths = sp.deaths;
    }
  }
  for (const id in players) {
    if (!data.players[id]) delete players[id];
  }
  bullets = data.bullets;
}

// ==========================================
// Combat & Shooting
// ==========================================
function fireWeapon(p, isSuper) {
  if (!p.alive) return;
  const cls = CLASSES[p.cls];

  if (isSuper) {
    if (p.superCharge < 100) return;
    p.superCharge = 0;
    p.timeSinceCombat = 0;
    p.revealTimer = 0.8;
    if (p.id === myId) sfx.play('super');

    const count = p.cls === 'tanque' ? 9 : p.cls === 'veloz' ? 5 : 3;
    const spread = p.cls === 'tanque' ? 0.65 : p.cls === 'veloz' ? 0.25 : 0.12;
    for (let i = 0; i < count; i++) {
      const offset = count === 1 ? 0 : (i / (count - 1) - 0.5) * spread;
      spawnBullet(p, p.angle + offset, cls.bulletSpeed * 1.15, cls.damage * 1.35, cls.range * 1.2, '#facc15', cls.bulletRadius + 2);
    }
    return;
  }

  if (p.ammo < 1) return;
  p.ammo -= 1;
  p.timeSinceCombat = 0;
  p.revealTimer = 0.7;
  if (p.id === myId) sfx.play('shoot');

  for (let i = 0; i < cls.pellets; i++) {
    const offset = (Math.random() - 0.5) * cls.spread;
    spawnBullet(p, p.angle + offset, cls.bulletSpeed, cls.damage, cls.range, cls.color, cls.bulletRadius);
  }
}

function spawnBullet(owner, angle, speed, damage, range, color, radius) {
  bullets.push({
    ownerId: owner.id,
    x: owner.x + Math.cos(angle) * (PLAYER_RADIUS + 6),
    y: owner.y + Math.sin(angle) * (PLAYER_RADIUS + 6),
    vx: Math.cos(angle) * speed,
    vy: Math.sin(angle) * speed,
    distLeft: range,
    damage,
    color,
    r: radius
  });
}

function spawnParticles(x, y, color, count = 8) {
  for (let i = 0; i < count; i++) {
    const ang = Math.random() * Math.PI * 2;
    const spd = 60 + Math.random() * 140;
    particles.push({
      x,
      y,
      vx: Math.cos(ang) * spd,
      vy: Math.sin(ang) * spd,
      life: 0.35,
      color
    });
  }
}

// ==========================================
// Input Listeners
// ==========================================
window.addEventListener('keydown', e => {
  const k = e.key.toLowerCase();
  keys[k] = true;
  if (k === ' ' && running) {
    e.preventDefault();
    triggerAction(true);
  }
});

window.addEventListener('keyup', e => {
  keys[e.key.toLowerCase()] = false;
});

canvas.addEventListener('mousemove', e => {
  const rect = canvas.getBoundingClientRect();
  mouse.x = e.clientX - rect.left;
  mouse.y = e.clientY - rect.top;
});

canvas.addEventListener('mousedown', e => {
  if (!running) return;
  if (e.button === 0) triggerAction(false);
  if (e.button === 2) triggerAction(true);
});

canvas.addEventListener('contextmenu', e => e.preventDefault());

function triggerAction(isSuper) {
  const me = players[myId];
  if (!me || !me.alive) return;
  if (gameMode === 'client' && hostConn?.open) {
    hostConn.send({
      type: 'input',
      keys: getLocalMoveVector(),
      angle: me.angle,
      shoot: !isSuper,
      super: isSuper
    });
  } else {
    fireWeapon(me, isSuper);
  }
}

function getLocalMoveVector() {
  let dx = 0;
  let dy = 0;
  if (keys['w'] || keys['arrowup']) dy -= 1;
  if (keys['s'] || keys['arrowdown']) dy += 1;
  if (keys['a'] || keys['arrowleft']) dx -= 1;
  if (keys['d'] || keys['arrowright']) dx += 1;
  if (dx !== 0 && dy !== 0) {
    const inv = 1 / Math.SQRT2;
    dx *= inv;
    dy *= inv;
  }
  return { dx, dy };
}

function resizeCanvas() {
  canvas.width = window.innerWidth;
  canvas.height = window.innerHeight;
}
window.addEventListener('resize', resizeCanvas);

// ==========================================
// Main Update Loop
// ==========================================
function gameLoop(now) {
  if (!running) return;
  const dt = Math.min(0.05, (now - lastTime) / 1000);
  lastTime = now;

  update(dt);
  render();
  updateHUD();

  requestAnimationFrame(gameLoop);
}

function update(dt) {
  const me = players[myId];
  if (me) {
    me.angle = Math.atan2(mouse.y + camera.y - me.y, mouse.x + camera.x - me.x);
  }

  if (gameMode === 'client') {
    // Client: smooth interpolation for all players + send input
    for (const id in players) {
      const p = players[id];
      p.x += (p.targetX - p.x) * Math.min(1, dt * 15);
      p.y += (p.targetY - p.y) * Math.min(1, dt * 15);
    }
    networkTickTimer += dt;
    if (networkTickTimer >= 0.033 && hostConn?.open && me) {
      networkTickTimer = 0;
      hostConn.send({
        type: 'input',
        keys: getLocalMoveVector(),
        angle: me.angle,
        shoot: false,
        super: false
      });
    }
    return;
  }

  // Host or Bots mode: authoritative simulation
  for (const id in players) {
    const p = players[id];
    const cls = CLASSES[p.cls];

    if (!p.alive) {
      p.respawnTimer -= dt;
      if (p.respawnTimer <= 0) {
        const sp = getSafeSpawn();
        p.x = sp.x;
        p.y = sp.y;
        p.hp = p.maxHp;
        p.ammo = 3;
        p.alive = true;
        p.timeSinceCombat = REGEN_DELAY;
      }
      continue;
    }

    // Movement
    let move = { dx: 0, dy: 0 };
    if (id === myId) {
      move = getLocalMoveVector();
    } else if (p.isBot) {
      move = updateBotAI(p, dt);
    } else if (p.remoteInput) {
      move = p.remoteInput;
    }

    p.x += move.dx * cls.speed * dt;
    p.y += move.dy * cls.speed * dt;
    resolveWallCollision(p);

    // Ammo reload
    if (p.ammo < 3) {
      p.ammo = Math.min(3, p.ammo + dt / cls.reloadTime);
    }

    // Health regeneration after 3s out of combat
    p.timeSinceCombat += dt;
    if (p.timeSinceCombat >= REGEN_DELAY && p.hp < p.maxHp) {
      p.hp = Math.min(p.maxHp, p.hp + REGEN_RATE * dt);
    }

    if (p.revealTimer > 0) p.revealTimer = Math.max(0, p.revealTimer - dt);
  }

  // Update bullets
  for (let i = bullets.length - 1; i >= 0; i--) {
    const b = bullets[i];
    const stepX = b.vx * dt;
    const stepY = b.vy * dt;
    b.x += stepX;
    b.y += stepY;
    b.distLeft -= Math.hypot(stepX, stepY);

    let remove = b.distLeft <= 0 || b.x < 0 || b.x > ARENA_W || b.y < 0 || b.y > ARENA_H;

    // Wall collision
    if (!remove) {
      for (const w of WALLS) {
        if (circleRectCollide(b.x, b.y, b.r, w.x, w.y, w.w, w.h)) {
          remove = true;
          spawnParticles(b.x, b.y, '#94a3b8', 4);
          break;
        }
      }
    }

    // Player collision
    if (!remove) {
      for (const id in players) {
        const target = players[id];
        if (!target.alive || target.id === b.ownerId) continue;
        const dist = Math.hypot(b.x - target.x, b.y - target.y);
        if (dist < PLAYER_RADIUS + b.r) {
          remove = true;
          target.hp -= b.damage;
          target.timeSinceCombat = 0;
          spawnParticles(b.x, b.y, b.color, 6);

          const shooter = players[b.ownerId];
          if (shooter) {
            shooter.superCharge = Math.min(100, shooter.superCharge + CLASSES[shooter.cls].superChargePerHit);
            if (shooter.id === myId) sfx.play('hit');
          }

          if (target.hp <= 0) {
            target.hp = 0;
            target.alive = false;
            target.respawnTimer = RESPAWN_TIME;
            target.deaths += 1;
            if (shooter) {
              shooter.kills += 1;
              if (shooter.id === myId) sfx.play('kill');
            }
            spawnParticles(target.x, target.y, CLASSES[target.cls].color, 16);
          }
          break;
        }
      }
    }

    if (remove) bullets.splice(i, 1);
  }

  // Particles
  for (let i = particles.length - 1; i >= 0; i--) {
    const pt = particles[i];
    pt.x += pt.vx * dt;
    pt.y += pt.vy * dt;
    pt.life -= dt;
    if (pt.life <= 0) particles.splice(i, 1);
  }

  // Broadcast state if host
  if (gameMode === 'host') {
    networkTickTimer += dt;
    if (networkTickTimer >= 0.033) {
      networkTickTimer = 0;
      broadcastState();
    }
  }
}

function updateBotAI(bot, dt) {
  const ai = bot.botAi;
  ai.changeTimer -= dt;
  ai.shootCd -= dt;

  // Find nearest living enemy
  let nearest = null;
  let minDist = Infinity;
  for (const id in players) {
    const other = players[id];
    if (other.id === bot.id || !other.alive) continue;
    const d = Math.hypot(other.x - bot.x, other.y - bot.y);
    const hidden = isInsideBush(other.x, other.y) && other.revealTimer <= 0 && d > BUSH_REVEAL_DIST;
    if (!hidden && d < minDist) {
      minDist = d;
      nearest = other;
    }
  }

  if (nearest) {
    bot.angle = Math.atan2(nearest.y - bot.y, nearest.x - bot.x);
    if (ai.shootCd <= 0 && minDist < CLASSES[bot.cls].range * 0.95) {
      if (bot.superCharge >= 100) {
        fireWeapon(bot, true);
      } else {
        fireWeapon(bot, false);
      }
      ai.shootCd = 0.45 + Math.random() * 0.4;
    }
    if (ai.changeTimer <= 0) {
      ai.moveAngle = bot.angle + (Math.random() - 0.5) * 1.4;
      ai.changeTimer = 0.8 + Math.random() * 0.8;
    }
  } else if (ai.changeTimer <= 0) {
    ai.moveAngle = Math.random() * Math.PI * 2;
    ai.changeTimer = 1.5 + Math.random();
  }

  return { dx: Math.cos(ai.moveAngle), dy: Math.sin(ai.moveAngle) };
}

// ==========================================
// Rendering
// ==========================================
function render() {
  const me = players[myId];
  if (me) {
    camera.x = me.x - canvas.width / 2;
    camera.y = me.y - canvas.height / 2;
  }

  ctx.fillStyle = '#0b1120';
  ctx.fillRect(0, 0, canvas.width, canvas.height);

  ctx.save();
  ctx.translate(-camera.x, -camera.y);

  // Arena floor & grid
  ctx.fillStyle = '#1e293b';
  ctx.fillRect(0, 0, ARENA_W, ARENA_H);

  ctx.strokeStyle = 'rgba(255,255,255,0.04)';
  ctx.lineWidth = 2;
  for (let x = 0; x <= ARENA_W; x += 80) {
    ctx.beginPath();
    ctx.moveTo(x, 0);
    ctx.lineTo(x, ARENA_H);
    ctx.stroke();
  }
  for (let y = 0; y <= ARENA_H; y += 80) {
    ctx.beginPath();
    ctx.moveTo(0, y);
    ctx.lineTo(ARENA_W, y);
    ctx.stroke();
  }

  // Arena border
  ctx.strokeStyle = '#f59e0b';
  ctx.lineWidth = 6;
  ctx.strokeRect(0, 0, ARENA_W, ARENA_H);

  // Bushes (underneath players, semi-transparent)
  for (const b of BUSHES) {
    ctx.fillStyle = 'rgba(22, 163, 74, 0.55)';
    ctx.fillRect(b.x, b.y, b.w, b.h);
    ctx.strokeStyle = 'rgba(74, 222, 128, 0.4)';
    ctx.lineWidth = 2;
    ctx.strokeRect(b.x, b.y, b.w, b.h);
  }

  // Walls
  for (const w of WALLS) {
    ctx.fillStyle = '#475569';
    ctx.fillRect(w.x, w.y, w.w, w.h);
    ctx.fillStyle = '#64748b';
    ctx.fillRect(w.x, w.y, w.w, 10);
    ctx.strokeStyle = '#0f172a';
    ctx.lineWidth = 3;
    ctx.strokeRect(w.x, w.y, w.w, w.h);
  }

  // Bullets
  for (const b of bullets) {
    ctx.beginPath();
    ctx.arc(b.x, b.y, b.r, 0, Math.PI * 2);
    ctx.fillStyle = b.color;
    ctx.fill();
    ctx.strokeStyle = '#fff';
    ctx.lineWidth = 1.5;
    ctx.stroke();
  }

  // Players
  for (const id in players) {
    const p = players[id];
    if (!p.alive) continue;

    const inBush = isInsideBush(p.x, p.y);
    const isMe = id === myId;
    let alpha = 1;

    if (inBush) {
      if (isMe) {
        alpha = 0.45;
      } else {
        const distToMe = me ? Math.hypot(p.x - me.x, p.y - me.y) : Infinity;
        if (p.revealTimer <= 0 && distToMe > BUSH_REVEAL_DIST) {
          continue; // Completely invisible to enemies outside!
        }
        alpha = 0.65;
      }
    }

    ctx.save();
    ctx.globalAlpha = alpha;
    const cls = CLASSES[p.cls];

    // Super ready aura
    if (p.superCharge >= 100) {
      ctx.beginPath();
      ctx.arc(p.x, p.y, PLAYER_RADIUS + 6, 0, Math.PI * 2);
      ctx.strokeStyle = '#facc15';
      ctx.lineWidth = 3;
      ctx.stroke();
    }

    // Body
    ctx.beginPath();
    ctx.arc(p.x, p.y, PLAYER_RADIUS, 0, Math.PI * 2);
    ctx.fillStyle = cls.color;
    ctx.fill();
    ctx.strokeStyle = isMe ? '#fde047' : '#0f172a';
    ctx.lineWidth = 3;
    ctx.stroke();

    // Aim barrel
    ctx.beginPath();
    ctx.moveTo(p.x, p.y);
    ctx.lineTo(p.x + Math.cos(p.angle) * (PLAYER_RADIUS + 10), p.y + Math.sin(p.angle) * (PLAYER_RADIUS + 10));
    ctx.strokeStyle = '#f8fafc';
    ctx.lineWidth = 5;
    ctx.lineCap = 'round';
    ctx.stroke();

    // Name & Health bar
    ctx.fillStyle = '#fff';
    ctx.font = 'bold 12px sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText(p.name, p.x, p.y - PLAYER_RADIUS - 16);

    const barW = 44;
    const barH = 6;
    ctx.fillStyle = 'rgba(0,0,0,0.6)';
    ctx.fillRect(p.x - barW / 2, p.y - PLAYER_RADIUS - 12, barW, barH);
    ctx.fillStyle = isMe ? '#4ade80' : '#ef4444';
    ctx.fillRect(p.x - barW / 2, p.y - PLAYER_RADIUS - 12, barW * (p.hp / p.maxHp), barH);

    ctx.restore();
  }

  // Particles
  for (const pt of particles) {
    ctx.fillStyle = pt.color;
    ctx.globalAlpha = Math.max(0, pt.life / 0.35);
    ctx.beginPath();
    ctx.arc(pt.x, pt.y, 4, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.globalAlpha = 1;

  ctx.restore();
}

function updateHUD() {
  const me = players[myId];
  if (me) {
    hudHpText.textContent = `${Math.ceil(me.hp)}/${me.maxHp}`;
    hudHpFill.style.width = `${(me.hp / me.maxHp) * 100}%`;

    hudAmmoSlots.forEach((slot, idx) => {
      const fill = Math.max(0, Math.min(1, me.ammo - idx));
      slot.style.width = `${fill * 100}%`;
    });

    hudSuperText.textContent = `${Math.floor(me.superCharge)}%`;
    hudSuperFill.style.width = `${me.superCharge}%`;
    hudSuperFill.classList.toggle('ready', me.superCharge >= 100);

    if (!me.alive) {
      respawnOverlay.classList.remove('hidden');
      respawnTimerEl.textContent = Math.ceil(me.respawnTimer);
    } else {
      respawnOverlay.classList.add('hidden');
    }
  }

  // Scoreboard
  const sorted = Object.values(players).sort((a, b) => b.kills - a.kills || a.deaths - b.deaths);
  scoreboardList.innerHTML = sorted
    .map(
      p => `<div class="sb-row ${p.id === myId ? 'me' : ''}">
        <span>${p.name}</span>
        <span>${p.kills} / ${p.deaths}</span>
      </div>`
    )
    .join('');
}
