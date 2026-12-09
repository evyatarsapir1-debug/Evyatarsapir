// Azura City — open world game bootstrap and main loop.
import * as THREE from 'three';
import * as WG from './world/worldGen.js';
const { districtAt } = WG;
const SLOWMO = 3.5;   // seconds of slow motion when the game starts
const _navDir = new THREE.Vector3();
import { heightAt, surfaces } from './world/terrain.js';
import { Pedestrians } from './npc/pedestrians.js';
import { RealPeople } from './npc/realPeople.js';
import { Jobs } from './game/jobs.js';
import { Story } from './game/story.js';
import { Life, START_OUTFIT } from './game/life.js';
import { InteriorManager } from './world/interiorManager.js';
import { Economy, fmt, FOODS, VESTS } from './game/economy.js';
import { PostFX } from './render/postfx.js';
import { LunaPark, LUNA } from './world/lunapark.js';
import { BoatTraffic } from './world/boats.js';
import { Military } from './world/military.js';
import { Crashes } from './game/crashes.js';
import { HitFX } from './game/hitfx.js';
import { Flight } from './game/flight.js';
import { Heists } from './game/heist.js';
import { Tuning, applyMods } from './game/tuning.js';
import { Characters } from './game/characters.js';
import { Gangs } from './game/gangs.js';
import { Robbery } from './game/robbery.js';
import { Voices } from './game/voice.js';
import { Police, POLICE_STATION, HOSPITAL } from './game/police.js';
import { CarSystems, fuelOf } from './vehicles/carSystems.js';
import { Services } from './game/services.js';
import { Ambience } from './core/ambience.js';
import { TestPark } from './world/testPark.js';
import { VEHICLE_TYPES } from './vehicles/vehicleTypes.js';
import { ShopUI, shopKind, JEWELS } from './game/shops.js';
import { WeaponSystem, WEAPONS, WEAPON_ORDER } from './game/weapons.js';
import { shared as vehicleMats, prewarmVehicleModel } from './vehicles/vehicleModels.js';
import { GPS } from './phone/gps.js';
import { Phone } from './phone/phone.js';
import { Missions, CONTACTS, MISSIONS } from './game/missions.js';
import { Radio } from './core/audio.js';
import { PARK_OFFSET, VILLA, FORCED_SHOPS, BANKS } from './world/layout.js';
import { AirportManager, LIVERIES } from './world/airport.js';
import { Combat } from './game/combat.js';
import { setAnisotropy } from './world/textures.js';
import { makeMaterials } from './world/worldBuilder.js';
import { ChunkManager } from './world/chunkManager.js';
import { Environment } from './world/sky.js';
import { Clouds } from './world/clouds.js';
import { StaticWorld } from './physics/collision.js';
import { RoadGraph, lightState } from './traffic/roadGraph.js';
import { Traffic } from './traffic/traffic.js';
import { VehicleManager } from './vehicles/vehicleManager.js';
import { Vehicle } from './vehicles/vehicle.js';
import { Player } from './player/player.js';
import { CameraRig } from './camera/cameraRig.js';
import { Input } from './core/input.js';
import { GameAudio } from './core/audio.js';
import { MiniMap } from './ui/minimap.js';
import { Creator, showScreen, bindSettings } from './ui/menus.js';
import { loadSettings, saveSettings, loadGame, saveGame, hasSave } from './core/storage.js';
import { defaultAppearance } from './character/characterModel.js';

const $ = (id) => document.getElementById(id);
const START = { x: 530, z: 545, facing: -Math.PI / 2 };
const CREATOR_SPOT = { x: 528, z: 548, facing: 0.5 };

class Game {
  constructor() {
    this.state = 'loading';
    this.settings = loadSettings();
    this.canvas = $('game');
    this.renderer = new THREE.WebGLRenderer({ canvas: this.canvas, antialias: true, powerPreference: 'high-performance' });
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.0;
    this.renderer.shadowMap.enabled = true;
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    setAnisotropy(Math.min(8, this.renderer.capabilities.getMaxAnisotropy()));
    this.scene = new THREE.Scene();
    this.camera = new THREE.PerspectiveCamera(62, innerWidth / innerHeight, 0.1, 2500);
    this.fx = new PostFX(this.renderer, this.scene, this.camera);
    this.clock = new THREE.Clock();
    this.time = 0;
    this.fpsAvg = 60;
    this.audio = new GameAudio();
    addEventListener('resize', () => this.resize());
    // block pinch / double-tap zoom of the whole page (Safari ignores user-scalable=no)
    for (const ev of ['gesturestart', 'gesturechange']) document.addEventListener(ev, (e) => e.preventDefault(), { passive: false });
    window.visualViewport?.addEventListener('resize', () => { if (this.state === 'playing') window.scrollTo(0, 0); });
    this.resize();
  }

  async load() {
    // the percentage on screen follows the GTA-style intro clock (see _startIntro); the real steps only change the text
    const devMenu = localStorage.getItem('azura_dev_menu') === '1' || /[?&]menu\b/.test(location.search);
    if (!devMenu) this._intro = this._startIntro();
    const step = async (pct, text) => { if (devMenu) { $('loadBar').style.width = pct + '%'; $('loadText').textContent = text; } await new Promise((r) => setTimeout(r, 0)); };
    await step(5, 'מתכנן את העולם...');
    this.graph = new RoadGraph();
    this.statics = new StaticWorld();
    this.mats = makeMaterials();
    this.env = new Environment(this.scene, this.renderer);
    this.clouds = new Clouds(this.scene);
    await step(25, 'סולל כבישים ומדרכות...');
    this.chunks = new ChunkManager(this.scene, this.mats, this.statics, surfaces);
    this.physCells = [];
    this.chunks.onCellsChanged = (cells) => { this.physCells = cells; this.vehicles?.syncCells(cells); };
    await step(45, 'מחנה רכבים...');
    this.vehicles = new VehicleManager(this.scene, this.statics);
    this.traffic = new Traffic(this.scene, this.graph, this.statics);
    this.peds = new Pedestrians(this.scene);
    this.interiors = new InteriorManager(this.scene, this.mats, this.statics);
    this.airport = new AirportManager(this.scene, this.statics, null);
    this.luna = new LunaPark(this.scene, this.statics);
    this.boats = new BoatTraffic(this.scene, this.statics);
    this.military = new Military(this.scene, this.statics);
    this.crashes = new Crashes(this.scene);
    this.hitfx = new HitFX(this.scene); this.hitStop = 0;
    this.police = new Police(this);
    this.carSys = new CarSystems(this);
    this.services = new Services(this);
    this.ambience = new Ambience(this);
    this.testPark = new TestPark(this);
    this.jewels = JEWELS;
    this.flight = new Flight(this);
    this.heist = new Heists(this);
    this.tuning = new Tuning(this);
    this.chars = new Characters(this);
    this.gangs = new Gangs(this);
    this.realPeople = new RealPeople(this);   // detailed human models for the people near the camera
    this.jobs = new Jobs(this);               // phone app: jobs and shifts
    this.robbery = new Robbery(this);
    this.voices = new Voices(this); this.peds.voice = this.voices;
    this.vehicleTypes = VEHICLE_TYPES;
    this.interiors.boardTexture = this.airport.boardTexture;
    this.player = new Player(this.scene, defaultAppearance());
    this.rig = new CameraRig(this.camera, this.statics);
    this.rig.flight = this.flight;
    this.econ = new Economy();
    this.life = new Life(this);               // needs, homes, businesses, bank: working your way up
    this.econ.onEat = (id, F) => this.life.onEat(id, F);
    this.story = new Story(this);
    this.player.onSleep = (k) => { this.story.s.sleptDay = this.life.s.day; this.life.sleep(k); };
    this.weapons = new WeaponSystem(this.scene, this.statics);
    this.weapons.game = this;                 // (throws leave from the real body's hand)
    this.weapons.audio = this.audio;
    this.combat = new Combat(this);
    this.headlight = new THREE.SpotLight(0xfff4e0, 0, 70, 0.55, 0.45, 1.3);
    this.scene.add(this.headlight, this.headlight.target);
    this.lampLights = [];
    for (let i = 0; i < 8; i++) { const l = new THREE.PointLight(0xffd59a, 0, 24, 1.6); l.visible = false; this.scene.add(l); this.lampLights.push(l); }
    this.input = new Input(this.canvas);
    this.minimap = new MiniMap($('minimap'), $('fullMap'));
    this.creator = new Creator((app) => this.player.model.setAppearance(app));
    this.shop = new ShopUI(this);
    this.gps = new GPS(this.scene, this.graph);
    this.missions = new Missions(this);
    this.radio = new Radio(this.audio);
    this.selectedStation = -1; this.radioOnFoot = false;
    this.phone = new Phone(this);
    this.applySettings(this.settings);
    bindSettings(this.settings, (s) => { this.applySettings(s); saveSettings(s); });
    await step(60, 'בונה שכונות...');
    this.chunks.update(520, 520, true);
    this.vehicles.syncCells(this.physCells);
    this.vehicles.update(0, 520, 520, []);
    // compile shaders up-front to avoid stutter on first view
    this.renderer.compile(this.scene, this.camera);
    await step(100, 'מוכן!');
    this._bindUI();
    this.renderer.setAnimationLoop(() => this.frame());
    if (devMenu) { this.toMenu(); return; }        // developer / test entry: the old main menu, no waiting
    // straight into the game, like GTA: when the intro reaches the end you are in the city (your saved game, or a new one)
    this.state = 'intro';
    await this._intro;
    if (hasSave()) this.continueGame(); else this.newGame();
    this.chars.enter();   // into the city the way a character switch looks: from the sky down onto you
  }

  // GTA-style loading: pictures from the game fade into each other with a slow pan; the counter climbs 10% every
  // 3 seconds up to 90%, holds 3 seconds, then 5 more seconds and the game starts (about 35 s). If the city is not
  // ready by then (very slow device) it stays on 90% until it is.
  _startIntro() {
    const slides = [...document.querySelectorAll('#loading .ld-slide')], cap = $('ldCap');
    let i = -1, z = 1;
    const next = () => {
      const prev = slides[i]; i = (i + 1) % slides.length; const s = slides[i];
      s.style.zIndex = ++z; s.classList.remove('on'); void s.offsetWidth; s.classList.add('on');
      if (prev && prev !== s) setTimeout(() => prev.classList.remove('on'), 1500);
      cap.classList.remove('on'); setTimeout(() => { cap.textContent = s.dataset.cap || ''; cap.classList.add('on'); }, 600);
    };
    const show = (pct) => { $('loadPct').textContent = pct + '%'; $('loadBar').style.width = pct + '%'; };
    next(); show(0);
    const slideT = setInterval(next, 4400);   // eight pictures across the ~35 s
    // read the real clock (not a tick counter), so a busy phone that delays a timer never stretches the intro
    const t0 = performance.now();
    return new Promise((resolve) => {
      let last = 0, told = false;
      const warm = Object.values(VEHICLE_TYPES);   // build every car model once behind the pictures (no stutter later) -
      const tick = setInterval(() => {
        const t = (performance.now() - t0) / 1000;
        // - during the hold at 90%, so the work never delays the percentages
        if (t >= 27.3 && warm.length) { try { prewarmVehicleModel(warm.shift()); } catch (e) { console.warn(e); } }
        const pct = Math.min(90, Math.floor(t / 3) * 10);
        if (pct !== last) { last = pct; show(pct); }
        if (t >= 30 && !told) { told = true; $('loadText').textContent = 'נכנס ללוס אנטוס...'; }   // 90% at 27 s, held 3 s
        if (t >= 35) { clearInterval(tick); clearInterval(slideT); resolve(); }                      // then 5 s more
      }, 100);
    });
  }

  applySettings(s) {
    const q = s.quality;
    const pr = Math.min(devicePixelRatio, q === 'high' ? 2 : q === 'medium' ? 1.5 : 1);
    this.renderer.setPixelRatio(pr);
    this.renderer.shadowMap.enabled = q !== 'low';
    this.env?.setQuality(q);
    this.fx?.setQuality(q); this.fx?.setSize(innerWidth, innerHeight);
    if (this.chunks) {
      this.chunks.radius = q === 'low' ? 260 : q === 'medium' ? 360 : 480;
      this.chunks.farRadius = q === 'low' ? 650 : q === 'medium' ? 950 : 1400;
      this.env?.setFogFar(this.chunks.farRadius);
    }
    this.baseRadius = this.chunks?.radius;
    if (this.camera) this.camera.far = (this.chunks?.farRadius || 1000) + 600;
    this.peds?.setDensity(q === 'low' ? 14 : q === 'medium' ? 24 : 34);
    this.camera?.updateProjectionMatrix();
    this.traffic?.setDensity(s.traffic);
    if (this.rig) { this.rig.sensitivity = s.sensitivity; this.rig.invertY = s.invertY; }
    this.audio.setVolume(s.volume);
    if (this.env) { if (s.weather && s.weather !== 'auto') { this.env.setWeather(s.weather); this.env.weatherT = 1e9; } else if (this.env.weatherT > 1e8) this.env.weatherT = 120; }
    $('fps').classList.toggle('hidden', !s.showFps);
    this.scene.traverse((o) => { if (o.material) [].concat(o.material).forEach((m) => { m.needsUpdate = true; }); });
  }

  resize() {
    this.renderer.setSize(innerWidth, innerHeight, false);
    this.camera.aspect = innerWidth / innerHeight;
    this.camera.updateProjectionMatrix();
    this.fx?.setSize(innerWidth, innerHeight);
  }

  _bindUI() {
    const unlock = () => this.audio.unlock();
    addEventListener('pointerdown', unlock); addEventListener('keydown', unlock);
    $('btnContinue').onclick = () => this.continueGame();
    $('btnNew').onclick = () => { this.pendingNew = true; $('btnNew').disabled = true; setTimeout(() => { $('btnNew').disabled = false; this.newGame(); }, 30); };   // you start as Miguel (look can be changed later)
    $('btnSettings').onclick = () => { this.settingsBack = 'menu'; showScreen('settings'); };
    $('btnExit').onclick = () => { this.save(); showScreen('exitScreen'); try { window.close(); } catch { /* ignore */ } };
    $('exitBack').onclick = () => this.toMenu();
    $('cBack').onclick = () => this.toMenu();
    $('cStart').onclick = () => {
      if (this.creatorBack === 'pause') { this.save(); this.resume(); return; }
      if (this.pendingNew || !hasSave()) this.newGame(); else { this.save(true); this.continueGame(); }
    };
    $('sHour').oninput = (e) => { this.env.hour = +e.target.value; };
    $('btnSettings').addEventListener('click', () => { $('sHour').value = this.env.hour; });
    $('sBack').onclick = () => this.toMenu();
    $('hBack').onclick = () => this.toMenu();
    // leaving the map after marking a spot: a short hint, the route itself is only the purple line on the map
    $('mapClose').onclick = () => { const marked = this.gps.dest && this.gps.dest !== this._markAtOpen; this.resume(); if (marked) this.toast('📍 תסתכל בסימון על המפה', 2); };
    $('bagClose').onclick = () => this.closeBag();
    this._bindFullMap();
    $('prompt').addEventListener('pointerdown', (e) => { e.preventDefault(); e.stopPropagation(); const k = $('prompt').dataset.key; if (k) this.input.pressed.add(k); });
    // no pause menu: leaving the app just saves and silences the game; coming back carries on
    document.addEventListener('visibilitychange', () => { if (document.hidden) { if (this.state === 'playing') this.save(); this.audio.mute(true); } else { this.audio.mute(false); this.clock.getDelta(); } });
  }

  // ------------------------------------------------------------------ states
  toMenu() {
    this.state = 'menu';
    showScreen('menu');
    $('btnContinue').disabled = !hasSave();
    $('hud').classList.add('hidden'); $('touch').classList.add('hidden');
    if (this.player.state === 'driving') this.player.object.visible = true;
    this.player.object.visible = false;
    this.menuAngle = 0;
  }

  toCreator(fromPause = false) {
    this.state = 'creator';
    if (!fromPause) this.creatorBack = 'menu';
    showScreen('creator');
    $('hud').classList.add('hidden'); $('touch').classList.add('hidden');
    const saved = loadGame();
    this.creator.set(fromPause ? this.player.model.app : (!this.pendingNew && saved?.appearance) || this.creator.app);
    $('cStart').textContent = fromPause ? 'שמור מראה' : 'התחל לשחק';
    this.creatorView = { yaw: CREATOR_SPOT.facing };
    this.player.object.visible = true;
    if (!fromPause) {
      this.previewVehicleSafe();
      this.player.setPosition(CREATOR_SPOT.x, CREATOR_SPOT.z, CREATOR_SPOT.facing);
      this.chunks.update(CREATOR_SPOT.x, CREATOR_SPOT.z, true);
    }
  }
  previewVehicleSafe() {
    // make sure the player model is not attached to a vehicle while previewing
    if (this.player.attached) { this.player._detach(); this.player.state = 'foot'; if (this.player.vehicle) this.player.vehicle.driver = null; this.player.vehicle = null; }
  }

  newGame() {
    this.previewVehicleSafe();
    this.chars.reset(START);
    this.player.model.setAppearance(this.chars.data.miguel.app); this.creator.app = { ...this.chars.data.miguel.app };
    this.player.setPosition(START.x, START.z, START.facing);
    this.player.state = 'foot';
    this.rig.yaw = START.facing; this.rig.pitch = 0.25; this.rig.first = true;
    this.playTime = 0;
    this.econ.reset(); this.econ.money = this.chars.data.miguel.money; this.equip(null); this.player.model.setVest(null);
    this.life.reset(); this.life.s.lastHour = this.env.hour; this.landmarksDirty();
    this.econ.money = 1000; this.econ.outfits = { miguel: START_OUTFIT, tavor: START_OUTFIT, jason: START_OUTFIT }; this.econ.outfitsOwned = [START_OUTFIT];   // the street: ₪1,000 and plain clothes
    this.missions.load(null); this.gps.clear();
    this.story.reset(); this.story.s.intro = false;
    this.save();
    this.startPlaying();
  }

  continueGame() {
    const s = loadGame();
    if (!s) return this.newGame();
    this.previewVehicleSafe();
    this.player.model.setAppearance(s.appearance || defaultAppearance());
    this.creator.app = { ...this.player.model.app };
    const p = s.player;
    this.chunks.update(p.x, p.z, true);
    this.player.setPosition(p.x, p.z, p.facing, p.y);
    this.player.state = 'foot';
    this.playTime = s.playTime || 0;
    this.econ.load(s.econ); this.equip(this.econ.equipped);
    this.life.load(s.life, true); this.story.load(s.story); this.landmarksDirty();
    this.player.model.setVest(this.econ.vest ? VESTS[this.econ.vest.type].color : null);
    this.chars.load(s.chars, START);
    if (s.world) { this.env.hour = s.world.hour ?? 10; this.env.setWeather(s.world.weather || 'clear'); }
    this.gps.clear();
    this.missions.load(s.missions);
    // cars you bought wait for you next to your home
    const hd = this.life.homeDoor();
    this.econ.ownedCars.forEach((c, i) => { const v = this.spawnVehicleNear(c.type, hd.x - 20 + i * 8, hd.z - 12); if (v) { v.owned = true; v.ownedRef = c; v.setColor(c.color); v.rebuildLod?.(); if (c.mods) { v.mods = { ...c.mods }; applyMods(v); } } });
    if (s.vehicle) {
      const vd = s.vehicle;
      this.chunks.update(vd.x, vd.z, true);
      const v = new Vehicle(vd.type, vd.color, vd.x, vd.z, vd.heading, vd.y);
      if (vd.y !== undefined) v.y = vd.y;
      v.damage = 0; if (vd.damage) v.addDamage(vd.damage, 0, 0);
      this.scene.add(v.object);
      this.vehicles.adopt(v);
      v.sync();
      this.player.forceIntoVehicle(v);
    }
    this.rig.yaw = s.vehicle ? s.vehicle.heading : p.facing; this.rig.first = true;
    this.startPlaying();
    this.toast('המשחק נטען — ממשיכים מאותה נקודה');
  }

  // ------------------------------------------------------------------ phone services
  playerPos() {
    const p = this.player, v = p.state === 'driving' ? p.vehicle : null;
    return { x: v ? v.x : p.x, z: v ? v.z : p.z, y: v ? v.y : p.y, facing: v ? v.heading : p.facing };
  }
  // named places shown on every map (icon + short name) and used for the "where am I" label
  landmarks() {
    if (this._landmarks) return this._landmarks;
    const find = (cells, pred) => { for (const [i, j] of cells) { const b = WG.cellData(i, j).buildings.find(pred); if (b) return b; } return null; };
    const door = (b) => b && { x: b.door.x + (b.door.x - b.x) * 0.15, z: b.door.z + (b.door.z - b.z) * 0.15 };
    const list = [
      ...this.life.landmarks(),
      ...this.story.landmarks(),
      { short: 'נמל תעופה', name: 'נמל התעופה לוס אנטוס — טרמינל', icon: '✈', color: '#1f5fa8', x: -300, z: 514 },
      { short: 'מרינה', name: 'מרינה מזרח', icon: '⚓', color: '#0e7c86', x: 2500, z: 510 },
      { short: 'משטרה', name: 'תחנת משטרה', icon: '🚓', color: '#1f3d7a', x: 750, z: 114 },
      { short: 'בית חולים', name: 'בית חולים', icon: '🏥', color: '#c0392b', x: 150, z: 214 },
      { short: 'סוכנות רכב', name: 'סוכנות רכב — קניית רכבים', icon: '🚗', color: '#2d6a4f', ...door(find([[8, 3]], (b) => b.sign === 'סוכנות רכב')) },
      { short: 'בל־ריב', name: 'בל־ריב, צרפת — נמל התעופה', icon: '🗼', color: '#23395b', x: 5000, z: 958 },
      { short: 'בסיס צבאי', name: 'בסיס צבאי — שער הכניסה', icon: '🪖', color: '#4b5320', x: -500, z: -20 },
      { short: 'לונה פארק', name: 'לונה פארק המרינה — גלגל ענק ורכבת הרים', icon: '🎡', color: '#d81b60', x: LUNA.x - 22, z: LUNA.z - 2 },
      { short: 'חנות נשקים', name: 'חנות נשקים', icon: '🎯', color: '#5b2c6f', ...door(find([[2, 5]], (b) => b.sign === 'חנות נשקים')) },
      { short: 'חנות בגדים', name: 'חנות בגדים — מרכז העיר', icon: '👕', color: '#c2185b', ...door(find([[7, 5]], (b) => b.sign === 'חנות בגדים')) },
      { short: 'גלידה', name: 'גלידת שקיעה', icon: '🍦', color: '#f39c12', ...door(find([[1, 15]], (b) => b.sign === 'גלידת שקיעה')) },
      { short: 'ספרייה', name: 'ספריית העיר', icon: '📚', color: '#6d4c41', ...door(find([[5, 18]], (b) => b.sign === 'ספריית העיר')) },
      ...BANKS.map((k) => ({ short: k.name, name: `${k.name} — שוד: שלל ${fmt(k.loot)}`, icon: '🏦', color: '#b8860b', ...door(find([k.key.split(',').map(Number)], (b) => b.bank?.id === k.id)) })),
    ].filter((L) => Number.isFinite(L.x));
    list.push({ short: 'הפארק העירוני', name: 'הפארק העירוני', icon: '🌳', color: '#2e7d32', x: 650, z: 750 });
    // every clothes / weapons / ice-cream / falafel shop in Los Antos gets its icon on the maps
    const KIND = { 'חנות בגדים': ['חנות בגדים', '👕', '#c2185b'], 'חנות נשקים': ['חנות נשקים', '🎯', '#5b2c6f'], 'גלידת שקיעה': ['גלידה', '🍦', '#f39c12'], 'פלאפל הכיכר': ['פלאפל', '🧆', '#8a6d1f'], 'חנות תכשיטים': ['תכשיטים', '💎', '#b8860b'], 'תיקון רכבים': ['תיקון רכבים', '🔧', '#3a6ea5'] };
    for (const [key, sign] of Object.entries(FORCED_SHOPS)) {
      const k = KIND[sign]; if (!k) continue;
      const [bx, bz] = key.split(',').map(Number);
      const pt = door(find([[bx, bz]], (b) => b.sign === sign));
      if (!pt || list.some((L) => Math.hypot(L.x - pt.x, L.z - pt.z) < 2)) continue;
      list.push({ short: k[0], name: `${sign} (${bx},${bz})`, icon: k[1], color: k[2], minor: true, ...pt });
    }
    this.minimap.landmarks = list;
    return (this._landmarks = list);
  }
  landmarksDirty() { this._landmarks = null; this.landmarks(); }
  places() {
    const find = (cells, pred) => { for (const [i, j] of cells) { const b = WG.cellData(i, j).buildings.find(pred); if (b) return b; } return null; };
    const door = (b) => b && { x: b.door.x + (b.door.x - b.x) * 0.2, z: b.door.z + (b.door.z - b.z) * 0.2 };
    const reg = WG.regionInfo(0, 1);
    const list = [
      ...this.landmarks().filter((L) => !L.minor).map((L) => ({ name: L.name, x: L.x, z: L.z })),
      { name: 'קניון המרינה', ...door(find([WG.regionInfo(2, 0).mall], (b) => b.mall)) },
      { name: 'פלאפל הכיכר', ...door(find([[7, 6]], (b) => b.sign === 'פלאפל הכיכר')) },
      { name: 'מוסך לוס אנטוס', ...door(find([[8, 3], [2, 7]], (b) => b.sign === 'מוסך לוס אנטוס')) },
      { name: 'התחנה המרכזית', x: 500, z: 992 },
      { name: 'כיכר העירייה', x: 550, z: 545 },
      { name: 'חוף לוס אנטוס', x: 1030, z: 300 },
      { name: 'גשר המפרץ', x: 1500, z: 502 },
      { name: 'חוף לוס אנטוס — רציפים וסירות', x: 1060, z: 250 },
    ];
    const last = this.player.lastVehicle;
    if (last && this.vehicles.kept.includes(last)) list.unshift({ name: `הרכב שלי (${last.T.name})`, x: last.x, z: last.z, radius: 6 });
    return list.filter((p) => Number.isFinite(p.x));
  }
  // a free roadside spot near (x, z) on the right-hand parking lane
  roadsideSpot(x, z) {
    let best = null, bd = Infinity;
    for (let gx = Math.round(x / 100) - 1; gx <= Math.round(x / 100) + 1; gx++) for (let gz = Math.round(z / 100) - 1; gz <= Math.round(z / 100) + 1; gz++) {
      const n = this.graph.node(gx, gz);
      for (const k of n.nbrs) {
        const m = this.graph.get(k);
        const dx = (m.x - n.x) / 100, dz = (m.z - n.z) / 100;
        for (const t of [25, 40, 55, 70]) {
          const px = n.x + dx * t - dz * PARK_OFFSET, pz = n.z + dz * t + dx * PARK_OFFSET;
          const d = Math.hypot(px - x, pz - z);
          if (d < bd && !this.vehicles.all().some((v) => Math.hypot(v.x - px, v.z - pz) < 6)) { bd = d; best = { x: px, z: pz, heading: Math.atan2(dx, dz) }; }
        }
      }
    }
    return best;
  }
  spawnVehicleNear(type, x, z) {
    const s = this.roadsideSpot(x, z);
    if (!s) return null;
    this.chunks.update(s.x, s.z, true);
    const v = new Vehicle(type, undefined, s.x, s.z, s.heading);
    this.scene.add(v.object); this.vehicles.adopt(v); v.sync();
    return v;
  }
  deliverVehicle(v) {
    if (!this.econ.pay(200, 'גרירה')) return 'אין מספיק כסף לגרירה';
    const p = this.playerPos(), s = this.roadsideSpot(p.x, p.z);
    if (!s) return 'אין מקום פנוי בקרבת מקום';
    v.x = s.x; v.z = s.z; v.heading = s.heading; v.y = 0; v.vx = v.vz = 0; v.sync();
    this.player.lastVehicle = v;
    return `ה${v.T.name} מחכה לך בצד הכביש`;
  }
  fastTravel(dest) {
    const p = this.playerPos(), km = Math.hypot(dest.x - p.x, dest.z - p.z) / 1000, cost = Math.round(15 + km * 14);
    if (this.player.state !== 'foot') return 'צריך לצאת מהרכב כדי לעלות למונית';
    if (!this.econ.pay(cost, 'נסיעה במונית')) return `הנסיעה עולה ${fmt(cost)} — אין מספיק כסף`;
    $('fade').classList.add('on');
    setTimeout(() => {
      const s = this.roadsideSpot(dest.x, dest.z) || dest;
      this.teleport(s.x + Math.sin(s.heading || 0) * 0 - 2.5 * Math.cos(s.heading || 0), s.z, 0);
      this.gps.clear();
      $('fade').classList.remove('on');
      this.toast(`הגעת ל${dest.name || 'יעד'} · ${fmt(cost)}`, 3);
    }, 900);
    return `סוגרים! הנסיעה עולה ${fmt(cost)}`;
  }
  callContact(id) {
    const M = this.missions, offer = MISSIONS.find((m) => m.giver === id && M.state[m.id] === 'available');
    const acts = [];
    let line;
    if (offer) { line = offer.offer; acts.push({ text: 'אני בעניין!', run: () => { M.accept(offer.id); return 'מעולה, היעד מסומן לך ב־GPS.'; } }); }
    switch (id) {
      case 'roni': line ||= 'מה קורה? הכל רגוע פה. תתקשר כשבא לך לצאת.'; break;
      case 'mom': line ||= 'חמוד! אכלת משהו היום? תקפוץ לבקר.'; acts.push({ text: 'אני בסדר, אמא', run: () => 'טוב, תשמור על עצמך ❤️' }); break;
      case 'falafel': line ||= 'פלאפל הכיכר, שלום!'; acts.push({ text: 'להזמין מנה (₪25)', run: () => { if (!this.econ.pay(25, 'פלאפל')) return 'אין מספיק כסף'; this.econ.addFood('falafel'); return 'פלאפל בפיתה נוסף לציוד. בתיאבון!'; } }); break;
      case 'mechanic': {
        line = 'מאיה מהמוסך. איך אפשר לעזור?';
        const v = this.player.lastVehicle;
        if (v && this.vehicles.kept.includes(v) && this.player.state !== 'driving') acts.push({ text: `שלחי גרר עם ה${v.T.name} (₪200)`, run: () => this.deliverVehicle(v) });
        if (this.player.state === 'driving') acts.push({ text: 'תקני לי את הרכב מרחוק? (₪400)', run: () => { if (!this.econ.pay(400, 'שירות דרך')) return 'אין מספיק כסף'; this.player.vehicle.repair(); return 'ניידת שירות תיקנה לך את הרכב.'; } });
        if (!acts.length) acts.push({ text: 'סתם רציתי להגיד שלום', run: () => 'שלום גם לך! המוסך פתוח תמיד.' });
        break;
      }
      case 'taxi': {
        line = 'מוניות לוס אנטוס, שלום! לשלוח אליך מונית? נסיעה לכל מקום בעיר: ₪40.';
        acts.push({ text: 'שלחו מונית אליי', run: () => this.services.call('taxi') });
        break;
      }
      case 'airport': {
        const f = this.airport?.departures?.() || [];
        line = f.length ? 'הטיסות הקרובות: ' + f.slice(0, 3).map((x) => `${x.dest} ${x.time} (${x.status})`).join(' · ') : 'נמל התעופה לוס אנטוס, טרמינל 1 פתוח 24 שעות.';
        acts.push({ text: 'נווט לטרמינל', run: () => { this.gps.set({ x: -300, z: 514, name: 'נמל התעופה', radius: 14 }, this.playerPos()); return 'הדרך מסומנת ב־GPS.'; } });
        break;
      }
    }
    return { line, actions: acts };
  }
  takePhoto() {
    this.renderer.render(this.scene, this.camera);
    const big = this.renderer.domElement, w = 360, h = Math.round(w * big.height / big.width);
    const c = document.createElement('canvas'); c.width = w; c.height = h;
    c.getContext('2d').drawImage(big, 0, 0, w, h);
    const p = this.playerPos();
    this.missions.onPhoto({ x: p.x, z: p.z, hour: this.env.hour });
    try { return c.toDataURL('image/jpeg', 0.72); } catch { return null; }
  }
  selectStation(i) {
    this.selectedStation = i;
    if (i < 0) { this.radio.stop(); return; }
    this.radio.play(i);
  }

  startPlaying() {
    this.state = 'playing';
    if (!this._slowDone) { this.slowMo = SLOWMO; this._slowDone = true; }   // the game opens in slow motion and eases into normal speed (once, when you first come in)
    showScreen(null);
    // drop focus from the name field and undo any scroll the keyboard caused, so the HUD fits the screen again
    document.activeElement?.blur?.(); window.scrollTo(0, 0);
    $('hud').classList.remove('hidden');
    $('touch').classList.toggle('hidden', !this.input.isTouch);
    document.body.classList.toggle('touch', !!this.input.isTouch);
    this.player.object.visible = true;
    this.chunks.update(this.player.x, this.player.z, true);
    this.saveTimer = 0;
    this.lastDistrict = null;
    this.missions.start();
    this.phone._badge();
    this.chars._hud();
    this.life._ui(); this.life.hud();
    this.input.endFrame();
  }

  _seats() {
    const out = [];
    for (const L of this.interiors.places()) if (L.spec.seats) for (const s of L.spec.seats) if (Math.abs(s.x - this.player.x) < 6 && Math.abs(s.z - this.player.z) < 6) out.push(s);
    return out;
  }
  equip(id) {
    this.econ.equipped = id && this.econ.weapons[id] ? id : null;
    if (this.econ.equipped) this.econ.gear = null;   // a weapon in hand replaces the parachute as selected gear
    this.weapons.attachGun(this.player, this.econ.equipped);
    this.player.armed = !!this.econ.equipped;
    this.player.hold = this.econ.equipped ? WEAPONS[this.econ.equipped].hold : null;
  }
  // equipment: empty hands -> each weapon you own -> your parachute pack (if you have one) -> back to empty hands
  cycleWeapon() {
    const owned = WEAPON_ORDER.filter((id) => this.econ.weapons[id]);
    const chute = this.econ.items.parachute > 0;
    if (!owned.length && !chute) { this.toast('אין לך ציוד — נשק ב"חנות נשקים", מצנח ב"חנות ציוד"', 2.5); return; }
    const list = [null, ...owned, ...(chute ? ['chute'] : [])];
    const cur = this.econ.gear === 'chute' ? 'chute' : this.econ.equipped;
    const next = list[(list.indexOf(cur) + 1) % list.length];
    this.econ.gear = next === 'chute' ? 'chute' : null;
    this.equip(next === 'chute' ? null : next);
    this.toast(next === 'chute' ? `🪂 מצנח (${this.econ.items.parachute}) — על הגב. קופצים מגובה ו"פתח מצנח"` : next ? WEAPONS[next].name : 'ידיים ריקות', 1.8);
  }
  // the parachute pack on your back while it is the selected gear
  _gearFrame(p) {
    const show = this.econ.gear === 'chute' && this.econ.items.parachute > 0 && p.state === 'foot' && !p.parachute;
    if (show && !this._pack) {
      const g = new THREE.Group(), cloth = new THREE.MeshStandardMaterial({ color: 0x2e3b4a, roughness: 0.85 }), strap = new THREE.MeshStandardMaterial({ color: 0x111111, roughness: 0.7 });
      const body = new THREE.Mesh(new THREE.BoxGeometry(0.3, 0.42, 0.14), cloth); body.position.set(0, 0.3, -0.19); g.add(body);
      const top = new THREE.Mesh(new THREE.BoxGeometry(0.26, 0.06, 0.12), new THREE.MeshStandardMaterial({ color: 0xe67e22, roughness: 0.7 })); top.position.set(0, 0.53, -0.19); g.add(top);
      for (const sx of [-1, 1]) { const st = new THREE.Mesh(new THREE.BoxGeometry(0.04, 0.46, 0.3), strap); st.position.set(sx * 0.1, 0.3, -0.04); g.add(st); }
      const handle = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.04, 0.03), new THREE.MeshStandardMaterial({ color: 0xd62020 })); handle.position.set(0.09, 0.2, 0.12); g.add(handle);
      g.traverse((o) => { if (o.isMesh) o.castShadow = true; });
      this._pack = g;
    }
    if (this._pack) {
      if (this._pack.parent !== p.model.spine) p.model.spine.add(this._pack);
      this._pack.visible = show;
    }
    if (this.econ.gear === 'chute' && !(this.econ.items.parachute > 0)) this.econ.gear = null;   // used it: back to empty hands
  }
  // swap the airport's AI jet for a flyable one at the same spot, and walk the player to its front door
  boardJet(jet, world) {
    const t = this.airport.take(jet);
    const v = new Vehicle('jet', Math.max(0, LIVERIES.indexOf(t.livery)), t.x, t.z, t.heading, 0);
    this.scene.add(v.object);
    this.vehicles.adopt(v);
    world.vehicles.push(v);
    this.player.enterVehicle(v, world);
    this.toast('בתא הטייס: "+ מהירות" מגביר מנוע, ג׳ויסטיק למעלה = טיפוס / המראה (מעל 210 קמ״ש), למטה = ירידה, ימינה/שמאלה = פנייה. או פשוט "המראה אוטומטית"', 6);
    return v;
  }
  // carjacking: the car leaves traffic / airport service and becomes a normal vehicle the player can keep
  jackCar(v) {
    this.police.crime(v.T.police ? 'copHit' : 'carjack', v.x, v.z);
    if (v.T.police || v.driver === 'police') { this.police.cars = this.police.cars.filter((c) => c !== v); v.siren = false; this.police.setWanted(Math.max(2, this.police.level), v.x, v.z); this.toast('🚓 גנבת ניידת משטרה! ★★', 2.5); }
    this.traffic.release(v);
    const i = this.airport.service.indexOf(v);
    if (i >= 0) this.airport.service.splice(i, 1);
    v.svc = null;
    this.boats.release(v);
    this.vehicles.markUsed(v);
  }
  // the dealership's display cars: real cars standing in the showroom while you are nearby (you can walk around them,
  // open the boot, get in and look at the cockpit - they can't be driven out)
  _showroom(dt) {
    const p = this.player;
    this._dealer ||= WG.cellData(8, 3).buildings.find((q) => q.sign === 'סוכנות רכב') || null;
    const b = this._dealer; if (!b) return;
    const near = Math.hypot(p.x - b.x, p.z - b.z) < 70;
    if (near && !this._display) {
      const spec = WG.specOf(b), door = b.door || { x: b.x, z: b.z };
      this._display = (spec.display || []).map((d, i) => {
        const v = new Vehicle(d.type, this.vehicleTypes[d.type].colors[i % this.vehicleTypes[d.type].colors.length], d.x, d.z, Math.atan2(door.x - d.x, door.z - d.z) + 0.7, (spec.rooms[0]?.y0 ?? 0.15) + 0.06);
        v.display = true; v.turn = !!d.turn; v.fuel = 1; this.scene.add(v.object); this.vehicles.adopt(v); v.sync();
        return v;
      });
    } else if (!near && this._display && Math.hypot(p.x - b.x, p.z - b.z) > 120 && !(p.vehicle?.display)) {
      for (const v of this._display) { this.scene.remove(v.object); const k = this.vehicles.kept.indexOf(v); if (k >= 0) this.vehicles.kept.splice(k, 1); }
      this._display = null;
    }
    if (this._display) for (const v of this._display) {
      if (v.turn && p.vehicle !== v) { v.heading += dt * 0.25; v.sync(dt); }   // the turntable
      else if (v.doorAngle !== v.doorTarget || (v.parts.trunk && Math.abs(v.parts.trunk.rotation.x - (v.trunkOpen ? 1.15 : 0)) > 0.01)) v.sync(dt);
    }
    if (p.state === 'driving' && p.vehicle?.display && !this._dispTip) { this._dispTip = true; this.toast('רכב תצוגה: אפשר לבדוק את תא הנהג (C למבט מבפנים) — לקנייה צא ועמוד ליד הרכב', 4); }
    if (!(p.state === 'driving' && p.vehicle?.display)) this._dispTip = false;
  }
  // a gas station (its forecourt) near x, z
  _nearStation(x, z) {
    const ix = Math.floor(x / 100), iz = Math.floor(z / 100);
    this._stations ||= new Map();
    for (let i = ix - 1; i <= ix + 1; i++) for (let j = iz - 1; j <= iz + 1; j++) {
      const k = i + ',' + j;
      if (!this._stations.has(k)) this._stations.set(k, WG.cellData(i, j).buildings.filter((b) => b.sign === 'דלק+'));
      for (const b of this._stations.get(k)) if (Math.hypot(b.x - x, b.z - z) < 30) return b;
    }
    return null;
  }
  // a parked car whose boot you are standing behind
  _bootNear(p) {
    for (const v of this.vehicles.all()) {
      if (!v.parts.trunk || v.driver || Math.abs(v.speed) > 0.3) continue;
      const fx = Math.sin(v.heading), fz = Math.cos(v.heading), bx = v.x - fx * (v.T.L / 2 + 0.55), bz = v.z - fz * (v.T.L / 2 + 0.55);
      if (Math.hypot(p.x - bx, p.z - bz) < 1.1 && Math.abs(p.y - v.y) < 1.5) return v;
    }
    return null;
  }
  myVehicleNear(r) {
    let best = null, bd = r;
    for (const v of this.vehicles.kept) {
      const d = Math.hypot(v.x - this.player.x, v.z - this.player.z);
      if (d < bd && v.driver !== 'ai') { bd = d; best = v; }
    }
    return best;
  }
  openShop(kind, name) {
    this.state = 'shop'; this.shop.show(kind, name);
    document.body.classList.add('shopping');   // nothing on screen hides the character while you look at clothes
    // fitting room: the character turns around to face you so you can see what you try on
    if (this.shop.tryOn) { this._fit = { facing: this.player.facing, yaw: this.player.facing + Math.PI }; this.player.facing += Math.PI; }
  }
  closeShop() {
    if (this.state !== 'shop') return;
    document.body.classList.remove('shopping');
    if (this._fit) { this.player.facing = this._fit.facing; this.player.object.rotation.y = this.player.facing; this._fit = null; }
    if (this._fitCam) { this.camera.fov = this._fitCam.fov0; this.camera.updateProjectionMatrix(); this._fitCam = null; }
    this.state = 'playing'; this.input.endFrame(); this.clock.getDelta();
  }
  _fittingFrame(dt) {
    const p = this.player;
    p.model.animate(dt, { speed: 0, grounded: true, mode: 'foot' });
    // drag across the screen to turn yourself and see the outfit from every side
    if (!this._fitDrag) {
      this._fitDrag = { on: false, x: 0, spin: 0 };
      const c = this.renderer.domElement, D = this._fitDrag;
      c.addEventListener('pointerdown', (e) => { if (this.state === 'shop') { D.on = true; D.x = e.clientX; } });
      addEventListener('pointermove', (e) => { if (D.on && this.state === 'shop') { D.spin += (e.clientX - D.x) * 0.012; D.x = e.clientX; } });
      addEventListener('pointerup', () => { D.on = false; });
    }
    // far enough to see the whole body, head to shoes, a little from the side so the outfit has depth
    // pick the direction with the most open space (never behind a wall), and widen the view if the room is tight
    if (!this._fitCam) {
      const f0 = p.facing, o = new THREE.Vector3(p.x, p.y + 1.1, p.z); let best = { a: f0, d: 0 };
      for (const da of [0.32, -0.32, 0, 0.8, -0.8, 1.3, -1.3]) {
        const a = f0 + da, r = this.weapons._ray(o, new THREE.Vector3(Math.sin(a), 0, Math.cos(a)), 4.2, [], [], null);
        const d = Math.min(3.2, r.dist - 0.35); if (d > best.d + 0.25) best = { a, d };
      }
      this._fitCam = { a: best.a, d: Math.max(1.6, Math.min(3.2, best.d)), fov0: this.camera.fov };
      this._fitDrag.spin = 0;
    }
    p.facing = this._fitCam.a + this._fitDrag.spin;   // facing the camera (a front view), turned by dragging
    p.object.position.set(p.x, p.y, p.z); p.object.rotation.y = p.facing; const f = p.facing;
    this.realPeople._player(dt);   // the real you, in what you are trying on
    const FC = this._fitCam, h = this.player.realBody ? 1.85 : 1.95 * (this.player.model.body.scale.y || 1);
    const want = THREE.MathUtils.radToDeg(2 * Math.atan((h * 0.62) / FC.d));   // vertical angle needed for head-to-shoes
    if (Math.abs(this.camera.fov - Math.max(FC.fov0, Math.min(95, want))) > 0.1) { this.camera.fov = Math.max(FC.fov0, Math.min(95, want)); this.camera.updateProjectionMatrix(); }
    this.camera.position.set(p.x + Math.sin(FC.a) * FC.d, p.y + 1.05, p.z + Math.cos(FC.a) * FC.d);
    this.camera.lookAt(p.x, p.y + 0.92, p.z);
    const r = document.querySelector('#shopPanel .creator-panel')?.getBoundingClientRect();
    const W = innerWidth, H = innerHeight;
    let cx = W / 2;
    if (r && r.width) { const lf = r.left, rf = W - r.right; if (Math.max(lf, rf) > 120) cx = rf >= lf ? (r.right + W) / 2 : r.left / 2; }
    if (Math.abs(cx - W / 2) > 2) this.camera.setViewOffset(W, H, -(cx - W / 2), 0, W, H); else if (this.camera.view?.enabled) this.camera.clearViewOffset();
    if (!this.creatorLight) { this.creatorLight = new THREE.PointLight(0xfff4e6, 0, 12, 1.6); this.scene.add(this.creatorLight); }
    this.creatorLight.intensity = this.player.realBody ? 6 : 30;   // the real people's skin and clothes are lit like the street
    this.creatorLight.position.set(p.x + Math.sin(f + 0.5) * 1.8, p.y + 2.2, p.z + Math.cos(f + 0.5) * 1.8);
  }
  // a bullet that hits you: you can take six; the seventh puts you down (a vest takes part of each hit, a car protects)
  shotHit(why) { this.hurt(this.player.state === 'driving' ? 6 : 15, why); }
  // health comes back by itself a few seconds after the last hit (eat for an instant boost)
  _regen(dt) {
    this._sinceHurt = (this._sinceHurt ?? 99) + dt;
    const E = this.econ;
    if (this._sinceHurt > 6 && E.health > 0 && E.health < 100) E.heal(dt * 4);
  }
  hurt(n, why) {
    if (n <= 0) return;
    this._sinceHurt = 0;
    // a vest takes part of the hit and wears out
    const V = this.econ.vest;
    if (V && V.armor > 0) {
      const ab = n * VESTS[V.type].prot; n -= ab; V.armor = Math.max(0, V.armor - ab * 2.2);
      if (V.armor <= 0) { this.econ.vest = null; this.player.model.setVest(null); this.toast('האפוד נהרס', 2); }
    }
    this.econ.hurt(n);
    $('hurtFlash').classList.remove('on'); void $('hurtFlash').offsetWidth; $('hurtFlash').classList.add('on');
    if (this.econ.health <= 0) this.knockedOut(why);
  }
  knockedOut(why) {
    const fee = Math.min(this.econ.money, 500);
    this.econ.money -= fee; this.econ.health = 100;
    this.police.clear();
    this.heist?.fail('התעלפת');
    this.respawnAt(HOSPITAL, `התעלפת${why ? ' (' + why + ')' : ''} והתעוררת בבית החולים. טיפול רפואי: ${fmt(fee)}`);
  }
  // move the player (out of any vehicle) to a place in the city
  respawnAt(place, msg) {
    this.previewVehicleSafe();
    const P = this.player;
    if (P.state !== 'foot') { const v = P.vehicle; if (v) v.driver = null; P.vehicle = null; P.state = 'foot'; P._detach?.(); P.object.visible = true; P.object.rotation.set(0, P.facing, 0, 'XYZ'); }
    this.teleport(place.x, place.z, Math.PI);
    if (msg) this.toast(msg, 4.5);
    this.save();
  }
  // car dealership: the bought vehicle waits on the road next to the dealer and is saved as yours
  buyVehicle(type, color) {
    const b = WG.cellData(8, 3).buildings.find((q) => q.sign === 'סוכנות רכב');
    const at = b ? b.door : this.playerPos();
    const v = this.spawnVehicleNear(type, at.x, at.z);
    if (!v) return 'אין מקום פנוי לרכב כרגע';
    if (color != null && v.color !== color) { v.color = color; v.parts.paint.color.setHex(color); v.parts.baseColor?.setHex(color); }
    v.owned = true;
    v.ownedRef = { type, color: v.color };
    this.econ.ownedCars.push(v.ownedRef);
    this.save();
    return `${v.T.name} חדש שלך! מחכה ליד הסוכנות (גם בטלפון ← הרכבים שלי)`;
  }
  openBag() {
    this.state = 'bag';
    const el = $('bagPanel'), list = el.querySelector('.items'), E = this.econ, p = this.player;
    const render = () => {
      list.innerHTML = '';
      const row = (name, desc, label, fn, disabled) => {
        const r = document.createElement('div'); r.className = 'srow';
        r.innerHTML = `<div class="sname"><b>${name}</b>${desc ? `<small>${desc}</small>` : ''}</div>`;
        const b = document.createElement('button'); b.className = 'sbuy'; b.type = 'button'; b.textContent = label; b.disabled = !!disabled;
        b.onclick = () => { const m = fn(); if (m) el.querySelector('.smsg').textContent = m; this.save(); render(); };
        r.appendChild(b); list.appendChild(r);
      };
      el.querySelector('.smoney').textContent = `${fmt(E.money)} · בריאות ${Math.round(E.health)}`;
      // weapons: pick what you hold
      const chuteOn = E.gear === 'chute';
      row('✋ ידיים ריקות', '', !E.equipped && !chuteOn ? 'נבחר' : 'לבחור', () => { E.gear = null; this.equip(null); this.closeBag(); return null; }, !E.equipped && !chuteOn);
      for (const id of WEAPON_ORDER) if (E.weapons[id]) row(`🔫 ${WEAPONS[id].name}`, `${E.weapons[id].ammo} יחידות תחמושת`, E.equipped === id ? 'נבחר' : 'לבחור', () => { this.equip(id); this.closeBag(); this.toast(WEAPONS[id].name, 1.5); return null; }, E.equipped === id);
      // the parachute: wear it on your back (jump from high up / a helicopter, then "פתח מצנח")
      row(`🪂 מצנח (${E.items.parachute})`, E.items.parachute ? 'על הגב — קופצים מגובה ולוחצים "פתח מצנח"' : 'קונים ב"חנות ציוד"', chuteOn ? 'על הגב' : 'ללבוש', () => { this.equip(null); E.gear = 'chute'; this.closeBag(); this.toast(`🪂 מצנח (${E.items.parachute}) — על הגב`, 2); return null; }, !E.items.parachute || chuteOn);
      // food bought in shops: eat it from the bag
      const foods = Object.entries(E.items.food || {}).filter(([, n]) => n > 0);
      if (!foods.length) row('🍽️ אין אוכל', 'קונים בגלידה, בפלאפל, בפיצה, בבית קפה…', '—', () => null, true);
      for (const [id, n] of foods) {
        const F = FOODS[id]; if (!F) continue;
        row(`${F.icon} ${F.name} ×${n}`, `+${F.heal} בריאות`, 'לאכול', () => {
          const eaten = E.eat(id); if (!eaten) return null;
          p.eating = eaten; p.eatT = 4.5;   // three bites, chewing, a swallow
          this.save(); this.closeBag();
          this.toast(`${eaten.icon} אכלת ${eaten.name} · +${eaten.heal} בריאות`, 2.2);
          return null;
        });
      }
      const v = p.state === 'driving' ? p.vehicle : this.myVehicleNear(8);
      row(`🧰 ערכות תיקון (${E.items.repairKit})`, v ? `ל${v.T.name} (נזק ${Math.round(v.damage)}%)` : 'צריך להיות ליד הרכב שלך', 'לתקן', () => { E.items.repairKit--; v.repair(); return 'הרכב תוקן'; }, E.items.repairKit < 1 || !v);
    };
    el.querySelector('.smsg').textContent = '';
    el.classList.add('show');
    render();
  }
  closeBag() { $('bagPanel').classList.remove('show'); if (this.state === 'bag') { this.state = 'playing'; this.input.endFrame(); this.clock.getDelta(); } }

  // Teleport helper (used by automated tests / debugging); loads the area first so you never fall through the world.
  teleport(x, z, facing = 0, y = 1000) {
    this.chunks.update(x, z, true);
    this.env.probeAll = true;          // refresh every reflection face at the new spot on the next frame
    this.player.setPosition(x, z, facing, y);
    this.interiors.update(0, this.player, true);
    this.rig.yaw = facing; this.rig.first = true;
  }

  resume() { this.state = 'playing'; showScreen(null); this.audio.mute(false); this.input.endFrame(); this.clock.getDelta(); }
  openMap() {
    this.state = 'map'; showScreen('mapScreen'); this._markAtOpen = this.gps.dest;
    const p = this.playerPos();
    this.fullView = { x: p.x, z: p.z, r: 900 };
    requestAnimationFrame(() => this.drawFullMap());
  }
  drawFullMap() {
    const p = this.playerPos();
    this.minimap.fullRoute = this.gps.route?.points || null;
    this.minimap.fullDest = this.gps.dest || null;
    $('mapClear').classList.toggle('show', !!this.gps.dest);
    this.minimap.drawFull(p.x, p.z, p.facing, this.fullView);
  }
  _bindFullMap() {
    const c = $('fullMap'), pts = new Map();
    let pinch = 0;
    const zoom = (k) => { this.fullView.r = Math.max(120, Math.min(1500, this.fullView.r * k)); this.drawFullMap(); };
    c.addEventListener('pointerdown', (e) => { c.setPointerCapture(e.pointerId); pts.set(e.pointerId, [e.clientX, e.clientY]); pinch = 0; });
    c.addEventListener('pointermove', (e) => {
      if (!pts.has(e.pointerId)) return;
      const prev = pts.get(e.pointerId);
      pts.set(e.pointerId, [e.clientX, e.clientY]);
      if (pts.size === 1) {
        // a finger always wobbles a little while tapping: the map only starts to pan after a real drag
        if (downAt && !dragging && Math.hypot(e.clientX - downAt[0], e.clientY - downAt[1]) < 14) return;
        dragging = true;
        const k = devicePixelRatio / this.minimap.fullScale;
        this.fullView.x -= (e.clientX - prev[0]) * k; this.fullView.z -= (e.clientY - prev[1]) * k;
        this.drawFullMap();
      } else if (pts.size === 2) {
        const [a, b] = [...pts.values()];
        const d = Math.hypot(a[0] - b[0], a[1] - b[1]);
        if (pinch) zoom(pinch / d);
        pinch = d;
      }
    });
    let downAt = null, downT = 0, dragging = false, multi = false;
    c.addEventListener('pointerdown', (e) => { if (pts.size > 1) multi = true; if (pts.size === 1) { downAt = [e.clientX, e.clientY]; downT = performance.now(); dragging = false; multi = false; } });
    const up = (e) => {
      // a tap (not a drag or a pinch) marks a GPS destination there
      const tap = e.type === 'pointerup' && pts.size === 1 && !multi && !dragging && downAt && Math.hypot(e.clientX - downAt[0], e.clientY - downAt[1]) < 18;
      if (tap) {
        const r = c.getBoundingClientRect(), k = devicePixelRatio / this.minimap.fullScale;
        const x = this.fullView.x + (downAt[0] - r.left - r.width / 2) * k, z = this.fullView.z + (downAt[1] - r.top - r.height / 2) * k;
        this.gps.set({ x, z, name: 'נקודה במפה', radius: 15 }, this.playerPos());
        this.drawFullMap();
        this.toast('📍 יעד סומן — הדרך בסגול', 1.6);
        this.audio.mech?.('dry');
      }
      pts.delete(e.pointerId); pinch = 0;
      if (!pts.size) { downAt = null; dragging = false; }
    };
    c.addEventListener('pointerup', up); c.addEventListener('pointercancel', up);
    c.addEventListener('wheel', (e) => { e.preventDefault(); zoom(e.deltaY > 0 ? 1.2 : 0.83); }, { passive: false });
    $('mapIn').onclick = () => zoom(0.7); $('mapOut').onclick = () => zoom(1.4);
    $('mapClear').onclick = () => { this.gps.clear(); this.drawFullMap(); this.toast('הסימון בוטל', 1.5); };
    $('gpsCancel').onclick = (e) => { e.stopPropagation(); this.gps.clear(); this.toast('הניווט בוטל', 1.5); };
    $('gpsCancel').addEventListener('pointerdown', (e) => e.stopPropagation());
    $('mapMe').onclick = () => { const p = this.playerPos(); this.fullView.x = p.x; this.fullView.z = p.z; this.drawFullMap(); };
  }

  save(appearanceOnly = false) {
    if (!this.player) return;
    const prev = loadGame();
    const p = this.player;
    let data;
    if (appearanceOnly && prev) data = { ...prev, appearance: this.creator.app };
    else {
      const v = p.state === 'driving' || p.state === 'entering' || p.state === 'exiting' ? p.vehicle : null;
      data = {
        appearance: p.model.app,
        player: { x: v ? v.x : p.x, z: v ? v.z : p.z, y: v ? v.y : p.y, facing: p.facing },
        vehicle: v ? { type: v.typeKey, color: v.color, x: v.x, z: v.z, y: v.y, heading: v.heading, damage: v.damage } : null,
        playTime: this.playTime || 0,
        econ: this.econ.toJSON(),
        life: this.life.toJSON(),
        story: this.story.toJSON(),
        world: { hour: this.env.hour, weather: this.env.weather },
        missions: this.missions.toJSON(),
        chars: this.chars.toJSON(),
      };
    }
    saveGame(data);
  }

  toast(text, secs = 3) {
    const t = $('toast'); t.textContent = text; t.classList.add('show');
    clearTimeout(this._toastT); this._toastT = setTimeout(() => t.classList.remove('show'), secs * 1000);
  }

  // ------------------------------------------------------------------ frame
  frame() {
    const dt = Math.min(0.05, this.clock.getDelta());
    if (this.state === 'intro') return;   // the loading pictures cover the screen: don't spend the phone's power drawing behind them
    this.time += dt;
    this.fpsAvg = this.fpsAvg * 0.95 + (1 / Math.max(dt, 0.001)) * 0.05;
    if (this.state === 'menu' || this.state === 'exit') this._menuFrame(dt);
    else if (this.state === 'creator') this._creatorFrame(dt);
    else if (this.state === 'shop' && this.shop.tryOn) this._fittingFrame(dt);
    else if (this.state === 'playing') this._playFrame(dt);
    else if (this.state === 'tuning') this.tuning.frame(dt);
    else if (this.state === 'switching') { this.chars.frame(dt); this.realPeople.update(dt); }   // the switch shot shows the real people too
    else if (this.state === 'story') { this.story.frame(dt); this.realPeople.update(dt); }
    else if (this.state === 'charwheel') this.chars.wheelFrame(dt);
    this._lights();
    this.clouds?.update(this.camera, this.env);
    this.fx.render();
    this.env.probe(this.camera);   // live reflections: one cube-map face per frame
  }

  // time of day + weather -> every light-dependent material
  _lighting(dt, cx, cz) {
    const L = this.env.tick(dt);
    this.fx?.update(L, this.env.hour);
    const n = L.night, M = this.mats;
    for (const st of ['glass', 'office', 'concrete', 'plaster', 'brick', 'industrial', 'storefront']) M['f_' + st].emissiveIntensity = Math.pow(n, 1.6) * (st === 'storefront' ? 1.1 : 0.75);   // lights come on gradually; lit windows glow, not blaze
    if (M.farWall) M.farWall.emissiveIntensity = Math.pow(n, 1.6) * 0.75;   // far buildings light up at night too
    M.lamp.emissiveIntensity = 0.6 + n * 2.6;
    M.signs.emissiveIntensity = 0.15 + n * 0.9;
    vehicleMats.head.emissiveIntensity = 0.4 + n * 3;
    vehicleMats.tail.emissiveIntensity = 0.3 + n * 1.6;
    const dry = 1 - L.wet * 0.35;
    for (const k of ['road', 'asphalt', 'lot', 'tiles', 'plaza']) { M[k].roughness = 0.9 - L.wet * 0.55; M[k].color.setScalar(dry); }
    M.water.color.setHex(0x7fb6cf).multiplyScalar(0.35 + 0.65 * (1 - n));
    // street lamps near the player actually light the street at night
    const want = this.settings.quality === 'low' ? 0 : this.settings.quality === 'medium' ? 4 : 8;
    this._lampT = (this._lampT || 0) - dt;
    if (this._lampT <= 0) {
      this._lampT = 0.5;
      const lamps = [];
      for (const [i, j] of this.physCells) for (const l of WG.cellData(i, j).lamps) { const d = (l.x - cx) ** 2 + (l.z - cz) ** 2; if (d < 70 * 70) lamps.push([d, l]); }
      lamps.sort((a, b) => a[0] - b[0]);
      this.lampLights.forEach((pl, k) => {
        const e = lamps[k];
        pl.visible = n > 0.05 && k < want && !!e;
        if (pl.visible) { const l = e[1]; pl.position.set(l.x + l.dx * 1.5, l.y + 6.6, l.z + l.dz * 1.5); }
      });
    }
    for (const pl of this.lampLights) pl.intensity = n * 22;
    return L;
  }

  _menuFrame(dt) {
    this._leaveCreatorView();
    this.menuAngle += dt * 0.05;
    const cx = 520, cz = 520, r = 230;
    const x = cx + Math.cos(this.menuAngle) * r, z = cz + Math.sin(this.menuAngle) * r;
    this.camera.position.set(x, 95, z);
    this.camera.lookAt(cx, 30, cz);
    this.chunks.update(cx, cz);
    this._lighting(dt, cx, cz);
    this.env.update(new THREE.Vector3(cx, 0, cz), dt, this.camera);
    const all = [...this.vehicles.all(), ...this.traffic.cars, ...this.airport.service, ...this.boats.list, ...this.police.cars, ...(this.police.gone || [])];
    for (const veh of all) veh.setFar(true);
    this.airport.update(dt, this.env.hour, cx, cz, all);
    this.traffic.update(dt, this.time, cx, cz, all, this.peds.obstacles());
    this.vehicles.update(dt, cx, cz, all, (x, z) => this.chunks.isPhysicsReady(x, z));
    this.peds.update(dt, this.time, { px: cx, pz: cz, player: this.player, vehicles: all, cells: this.physCells, graph: this.graph, statics: this.statics, benches: this.chunks.benches });
  }

  _creatorFrame(dt) {
    const p = this.player;
    this.input.poll();
    if (this.input.lookDX) p.facing += this.input.lookDX * 0.01;
    this.input.endFrame();
    p.model.animate(dt, { speed: 0, grounded: true, mode: 'foot' });
    if (p.state === 'foot') { p.object.position.set(p.x, p.y, p.z); p.object.rotation.y = p.facing; }
    const f = this.creatorView.yaw;
    const camDist = 3.4;
    const pos = new THREE.Vector3(p.x + Math.sin(f) * camDist, p.y + 1.35, p.z + Math.cos(f) * camDist);
    this.camera.position.copy(pos);
    this.camera.lookAt(p.x, p.y + 0.95, p.z);
    // show the character in the free part of the screen next to the panel (shift the projection, not the camera)
    const r = document.querySelector('#creator .creator-panel')?.getBoundingClientRect();
    const W = innerWidth, H = innerHeight;
    let cx = W / 2;
    if (r && r.width) {
      const leftFree = r.left, rightFree = W - r.right;
      if (Math.max(leftFree, rightFree) > 140) cx = rightFree >= leftFree ? (r.right + W) / 2 : r.left / 2;
    }
    if (Math.abs(cx - W / 2) > 2) this.camera.setViewOffset(W, H, -(cx - W / 2), 0, W, H);
    else if (this.camera.view?.enabled) this.camera.clearViewOffset();
    // studio light so the character is clearly visible even at night
    if (!this.creatorLight) { this.creatorLight = new THREE.PointLight(0xfff4e6, 0, 12, 1.6); this.scene.add(this.creatorLight); }
    this.creatorLight.intensity = 45;
    this.creatorLight.position.set(p.x + Math.sin(f + 0.5) * 2.2, p.y + 2.4, p.z + Math.cos(f + 0.5) * 2.2);
    this.env.update(p.object.position);
  }

  _leaveCreatorView() {
    if (this.camera.view?.enabled) this.camera.clearViewOffset();
    if (this.creatorLight) this.creatorLight.intensity = 0;
  }

  _playFrame(dt) {
    if (this.slowMo > 0) { this.slowMo -= dt; const k = Math.min(1, Math.max(0, 1 - this.slowMo / SLOWMO)); dt *= 0.18 + 0.82 * k * k; }
    // hit-stop: a heavy blow freezes the action for a split second (feels like a real impact)
    if (this.hitStop > 0) { this.hitStop -= dt; dt *= 0.15; }
    this._leaveCreatorView();
    const input = this.input, p = this.player;
    input.poll();
    this.playTime = (this.playTime || 0) + dt;
    if (input.wasPressed('map')) { this.openMap(); input.endFrame(); return; }
    if (input.wasPressed('camera')) this.rig.toggleMode();
    // car controls: engine (Y), lights (L), boot (U)
    { const cv = this.player.state === 'driving' ? this.player.vehicle : null;
      if (cv && (cv.T.kind === 'car' || cv.isTwoWheel) && !cv.T.mil && cv.T.kind !== 'bike') {
        if (input.wasPressed('engine')) this.toast(this.carSys.toggleEngine(cv), 2);
        if (input.wasPressed('light')) this.toast(this.carSys.toggleLights(), 2);
        if (input.wasPressed('trunk')) this.toast(this.carSys.toggleTrunk(cv), 2);
        if (!this._carTip && cv.T.kind === 'car') { this._carTip = true; if (!this.input.isTouch) this.toast('Y מנוע · L אורות · U תא מטען · C מבט מתא הנהג (גרור כדי להסתכל לצדדים)', 4.5); }
      } }
    if (input.wasPressed('bag')) { this.openBag(); input.endFrame(); return; }
    if (input.wasPressed('life')) { this.life.open(); input.endFrame(); return; }
    if (input.wasPressed('switch')) { this.chars.open(); input.endFrame(); return; }
    if (input.wasPressed('phone')) this.phone.toggle();
    if (input.wasPressed('cycle')) { this.cycleWeapon(); this.aiming = false; }
    // aim button (touch: tap to toggle, keyboard Z) or hold the right mouse button
    if (input.wasPressed('aim')) this.aiming = !this.aiming;
    if (!(this.econ.equipped && p.state === 'foot')) this.aiming = false;
    const aimingNow = !!(this.econ.equipped && p.state === 'foot' && (this.aiming || input.mouseAim) && !WEAPONS[this.econ.equipped].thrown && !WEAPONS[this.econ.equipped].placed);
    if (aimingNow) p.aimT = Math.max(p.aimT || 0, 0.25);
    this.rig.aimMode = aimingNow ? (this.econ.equipped === 'nz' ? 'scope' : 'aim') : null;
    input.fireByMouse = p.state === 'driving' && (p.vehicle?.T.tank || p.vehicle?.T.fighter) ? 'hold' : p.state !== 'foot' ? false : this.econ.equipped ? 'hold' : 'tap';

    const all = [...this.vehicles.all(), ...this.traffic.cars, ...this.airport.service, ...this.boats.list, ...this.police.cars, ...(this.police.gone || [])];
    const pedObs = this.peds.obstacles();
    const world = {
      flight: this.flight,
      statics: this.statics, vehicles: all, benches: this.life.nearDoor(p) ? [] : this.chunks.benches, peds: pedObs,   // at a home / business door the door wins over a bench
      onVehicleUsed: (v) => this.vehicles.markUsed(v),
      econ: this.econ, onHurt: (n, why) => this.hurt(n, why), onMessage: (m) => this.toast(m, 2), onLeaveRide: (rv) => this.services.leftRide(rv),
      seats: this._seats(), pedPositions: this.peds.peds,
      onJack: (v) => this.jackCar(v),
      onYank: (v, ped) => { this.peds.yank(ped, v, p); this.audio.impact?.(3); this.rig.shake = Math.max(this.rig.shake, 0.15); },
    };
    this.interiors.update(dt, p);
    // bank heists (start at the entrance inside a bank, then each stage's spot): they take priority over sitting on a
    // chair nearby etc., so the E / "פעולה" press goes to the heist before the player handles it
    const hp = p.state === 'foot' ? this.heist.promptFor(p) : null;
    if (hp && input.wasPressed('interact')) { input.pressed.delete('interact'); hp.action(); }
    // garage: drive slowly onto the turntable inside the workshop
    const tp = p.state === 'driving' ? this.tuning.promptFor(p.vehicle) : null;
    const gp = !hp ? (this.robbery.promptFor(p) || this.jobs.promptFor(p) || this.gangs.promptFor(p)) : null;   // kick open a counter door / join or leave a gang
    if (gp && input.wasPressed('interact')) { input.pressed.delete('interact'); gp.action(); }
    if (tp && input.wasPressed('interact')) { input.pressed.delete('interact'); tp.action(); if (this.state === 'tuning') { input.endFrame(); return; } }
    p.update(dt, input, this.rig.yaw, world);
    if (hp && p.state === 'foot' && (!p.prompt || p.prompt.key === 'interact')) p.prompt = { key: 'interact', text: hp.text };
    if (tp && p.state === 'driving') p.prompt = { key: 'interact', text: tp.text, drive: true };
    if (gp && p.state === 'foot' && (!p.prompt || p.prompt.key === 'interact')) p.prompt = { key: 'interact', text: gp.text };
    // luna park rides at the marina
    if (!p.prompt && p.state === 'foot') {
      const lp = this.luna.promptFor(p);
      if (lp) {
        p.prompt = { key: 'interact', text: lp.text };
        if (input.wasPressed('interact')) {
          if (!this.econ.pay(lp.price, lp.ride === 'wheel' ? 'גלגל ענק' : 'רכבת הרים')) this.toast('אין מספיק כסף', 2);
          else { this.luna.start(lp.ride, p); this.toast(lp.ride === 'wheel' ? '🎡 עלית לגלגל הענק! (₪10)' : '🎢 תחזיק חזק! רכבת ההרים יוצאת (₪20)', 3); }
        }
      }
    }
    // board a passenger jet standing at the airport
    if (!p.prompt && p.state === 'foot') {
      const jet = this.airport.boardable(p);
      if (jet) {
        p.prompt = { key: 'vehicle', text: 'היכנס: מטוס נוסעים', label: 'היכנס למטוס' };
        if (input.wasPressed('vehicle') || input.wasPressed('interact')) this.boardJet(jet, world);
      }
    }
    // elevator call buttons on landings
    if (!p.prompt) {
      const ep = this.interiors.promptFor(p);
      if (ep) { p.prompt = { key: 'interact', text: ep.text }; if (input.wasPressed('interact')) ep.action(); }
    }
    // homes and businesses for sale: their doors
    if (!p.prompt && p.state === 'foot') {
      const lp = this.story.promptFor(p) || this.story.sidePrompt(p) || this.life.promptFor(p);
      if (lp) { p.prompt = { key: 'interact', text: lp.text }; if (input.wasPressed('interact')) { lp.action(); input.endFrame(); return; } }
    }
    // the wardrobe in the villa: change into any clothes you own
    if (!p.prompt && p.state === 'foot') {
      outer: for (const L of this.interiors.places()) {
        for (const w of L.spec.wardrobes || (L.spec.wardrobe ? [L.spec.wardrobe] : [])) {
          if (Math.abs(w.y - p.y) > 1 || Math.hypot(w.pt[0] - p.x, w.pt[1] - p.z) > 2.0) continue;
          if (L.b?.villa && !this.life.ownsVilla()) { p.prompt = { key: 'interact', text: '🔒 הארון של בעלי הווילה' }; break outer; }
          p.prompt = { key: 'interact', text: '👕 ארון בגדים — להחליף בגדים' };
          if (input.wasPressed('interact')) { this.openShop('wardrobe', 'הבית שלי'); input.endFrame(); return; }
          break outer;
        }
      }
    }
    // gas station: stop next to the pumps to fill up (or charge an electric car)
    if ((!p.prompt || p.prompt.key === 'vehicle') && p.state === 'driving' && p.vehicle && (p.vehicle.T.kind === 'car' || p.vehicle.isTwoWheel) && !p.vehicle.T.mil && p.vehicle.T.kind !== 'bike' && Math.abs(p.vehicle.speed) < 1) {
      const v = p.vehicle, st = this._nearStation(v.x, v.z);
      if (st && fuelOf(v) < 0.97) {
        const cost = Math.max(10, Math.round((1 - v.fuel) * (v.T.electric ? 120 : 260)));
        p.prompt = { key: 'interact', drive: true, text: v.T.electric ? `⚡ טען את הסוללה (₪${cost})` : `⛽ תדלק מיכל מלא (₪${cost})` };
        if (input.wasPressed('interact')) {
          if (!this.econ.pay(cost, v.T.electric ? 'טעינה' : 'דלק')) this.toast('אין מספיק כסף', 2);
          else { v.fuel = 1; this.toast(v.T.electric ? '🔋 הסוללה טעונה במלואה' : '⛽ המיכל מלא', 2.5); this.audio.mech?.('door'); }
          input.endFrame(); return;
        }
      }
    }
    // in the showroom: buy the display car you are standing next to (or sit in it first with F)
    if ((!p.prompt || p.prompt.key === 'vehicle') && p.state === 'foot' && this._display?.length) {
      for (const c of this._display) {
        if (Math.hypot(p.x - c.x, p.z - c.z) > c.T.L / 2 + 1.4) continue;
        const price = c.T.price || 0;
        p.prompt = { key: 'interact', alsoVehicle: true, label: 'שב בפנים', text: `🚗 קנה ${c.T.name} — ₪${price.toLocaleString()}${this.input.isTouch ? '' : ' (E) · F לשבת בפנים'}` };
        if (input.wasPressed('interact')) {
          if (!this.econ.pay(price, 'רכב חדש')) this.toast(`אין מספיק כסף (צריך ₪${price.toLocaleString()})`, 2.5);
          else this.toast(this.buyVehicle(c.typeKey, c.color), 4);
          input.endFrame(); return;
        }
        break;
      }
    }
    // on foot behind a car: open / close its boot
    if (!p.prompt && p.state === 'foot') {
      const c = this._bootNear(p);
      if (c) { p.prompt = { key: 'interact', text: c.trunkOpen ? 'סגור את תא המטען' : '🧳 פתח את תא המטען' }; if (input.wasPressed('interact')) { this.toast(this.carSys.toggleTrunk(c), 2); input.endFrame(); return; } }
    }
    // shop counters
    if (!p.prompt && p.state === 'foot') {
      const JB = this.jobs?.cur?.b;
      outer: for (const L of this.interiors.places()) {
        if (JB && JB.sign === L.b.sign && Math.hypot(JB.x - L.b.x, JB.z - L.b.z) < 1) continue;   // you work here: no "buy" prompt behind your own counter
        const list = [...(L.spec.counter ? [{ ...L.spec.counter, name: L.b.sign }] : []), ...(L.spec.counters || [])];
        for (const c of list) {
          if (c.lobby) continue;
          const kind = shopKind(c.name);
          if (!kind || Math.abs(c.y - p.y) > 1 || Math.hypot(c.pt[0] - p.x, c.pt[1] - p.z) > 2.4) continue;
          p.prompt = { key: 'interact', text: `קנייה — ${c.name}` };
          if (input.wasPressed('interact')) { this.openShop(kind, c.name); input.endFrame(); return; }
          break outer;
        }
      }
    }
    const v = p.state === 'driving' ? p.vehicle : null;
    if (v && v.lastImpact > 4) { this.rig.shake = Math.min(1, v.lastImpact / 15); this.audio.impact(v.lastImpact); if (v.lastImpact > 12) this.hurt(Math.round((v.lastImpact - 12) * 2.5), 'תאונה'); v.lastImpact = 0; }
    if (v) v.horn = input.isHeld('horn');

    const focusX = v ? v.x : p.x, focusZ = v ? v.z : p.z;
    const obstacles = p.state === 'foot' || p.state === 'sitting' ? [{ x: p.x, z: p.z, r: 0.5 }, ...pedObs] : pedObs;
    if (v && v.isAir && v.airborne && v.y > 25) this.traffic.spawnTimer = Math.max(this.traffic.spawnTimer, 0.5);   // high in the air: no new traffic below (nobody sees it, it only costs frames)
    this.traffic.update(dt, this.time, focusX, focusZ, all, obstacles);
    this.services.update(dt, all);
    for (const pv of all) if (pv.ditchEvt) {   // a plane went into the sea
      const e = pv.ditchEvt; pv.ditchEvt = null;
      this.weapons.splash(new THREE.Vector3(e.x, e.y, e.z), pv.T.fighter ? 1 : 1.6);
      this.audio.impact?.(16); this.audio.gunshot?.('heavy');
      if (Math.hypot(e.x - p.x, e.z - p.z) < 80) this.rig.shake = Math.max(this.rig.shake, 0.9);
      if (pv === p.vehicle) this.hurt(15, 'התרסקות בים');   // no message: the splash says it all
    }
    // every AI car has someone at the wheel
    for (const car of all) if (car.driver === 'ai' && !car.driverPed && !car.isAir && !car.removed) this.peds.addDriver(car);
    this.vehicles.update(dt, focusX, focusZ, all, (x, z) => this.chunks.isPhysicsReady(x, z), !!(v && v.isAir && v.airborne && v.y > 25));
    this.boats.update(dt, focusX, focusZ, all);
    this.peds.update(dt, this.time, { px: focusX, pz: focusZ, player: p, aiming: aimingNow, onReport: (who) => { if (!this.police.level) { this.police.setWanted(1, p.x, p.z); this.toast('📞 אזרח דיווח למשטרה — ★', 2.5); } }, copsArmed: this.police.level >= 3, vehicles: all, cells: this.physCells, graph: this.graph, statics: this.statics, benches: this.chunks.benches, places: this.interiors.places(),
      onCrime: (k, x, z) => this.police.crime(k, x, z),
      onRunOver: (ped, sp) => { this.audio.impact?.(Math.min(9, sp * 0.4)); this.rig.shake = Math.max(this.rig.shake, Math.min(0.35, sp * 0.02)); if (ped.killed) this.combat._drop(ped); },
      onPlayerHit: (who, n, type) => {
        // you got hit: flinch, impact burst, camera jolt, a short hit-stop; a kick shoves you back
        this.hurt(n, 'קטטה'); p.combatT = 3;
        p.hitT = 0.4; p.hitKind = type === 'kick' ? 'body' : 'head'; p.hitSide = Math.random() < 0.5 ? 1 : -1;
        const dx = p.x - who.x, dz = p.z - who.z, L = Math.hypot(dx, dz) || 1, push = type === 'kick' ? 0.6 : type === 'hook' ? 0.35 : 0.2;
        p.x += dx / L * push; p.z += dz / L * push;
        this.hitfx.impact(p.x - dx / L * 0.2, p.y + (type === 'kick' ? 1.05 : 1.6), p.z - dz / L * 0.2, type === 'kick' || type === 'hook' ? 'heavy' : 'hit');
        this.rig.shake = Math.max(this.rig.shake, type === 'kick' || type === 'hook' ? 0.45 : 0.28);
        this.hitStop = type === 'kick' || type === 'hook' ? 0.08 : 0.045;
        this.audio.impact?.(type === 'kick' ? 6 : 4);
      } });
    this.airport.update(dt, this.env.hour, focusX, focusZ, all);
    const ride = this.luna.update(dt, focusX, focusZ);
    if (ride?.done) this.toast(ride.done, 3);
    // GPS, missions, phone, radio
    const pp = this.playerPos();
    const g = this.gps.update(dt, pp.x, pp.z);
    if (g?.arrived && !g.arrived.mission) this.toast(`הגעת ליעד: ${g.arrived.name || ''}`, 2.5);
    this.missions.update(dt);
    this._phoneT = (this._phoneT || 0) - dt;
    if (this._phoneT <= 0) { this._phoneT = 0.5; this.phone.tick(); }
    const wantRadio = this.selectedStation >= 0 && (p.state === 'driving' || this.radioOnFoot);
    if (wantRadio && this.radio.station !== this.selectedStation) this.radio.play(this.selectedStation);
    if (!wantRadio && this.radio.station >= 0) this.radio.stop();
    if (p.state === 'sitting' && p.seq?.seat.kind === 'sleep' && p.seq.phase === 'idle') this.econ.heal(dt * 3);
    this.life.update(dt);
    this.story.update(dt);
    this.combat.update(dt, {
      player: p, input, econ: this.econ, pedSys: this.peds, vehicles: all,
      onShake: (k) => { this.rig.shake = Math.max(this.rig.shake, k); },
    });
    this.weapons.update(dt, {
      player: p, econ: this.econ, input, camera: this.camera, vehicles: all,
      peds: this.peds.peds.filter((q) => q.state !== 'inside' && !q.car && q.state !== 'pulled' && q.state !== 'thrown'),
      scare: (ped, src, hit) => this.peds.scare(ped, src, hit), hurtPlayer: (n) => this.hurt(n, 'פיצוץ'),
      hitDriver: (veh) => this.peds.shootDriver(veh, p),
      hitPed: (ped, dmg, zone) => { const r = zone ? this.peds.shot(ped, p, zone) : this.peds.hit(ped, p, dmg, true); if (r === 'dead') this.combat._drop(ped); if (r && !ped.criminal) this.police.crime(ped.app.cop ? 'copHit' : r === 'dead' ? 'kill' : 'assault', ped.x, ped.z); },
      onShot: (W) => { this.audio.gunshot?.(W.kind); this.gangs.onShot(p.x, p.z); }, onCrime: (k, x, z) => this.police.crime(k, x, z),
      onRecoil: (k) => { this.rig.pitch -= k; },
      onShake: (k) => { this.rig.shake = Math.max(this.rig.shake, k); }, message: (m) => this.toast(m, 2),
    });
    this.police.update(dt, { vehicles: all });
    this.hitfx.update(dt);
    this.flight.update(dt);
    this.heist.update(dt);
    this.tuning.update(dt);
    this.gangs.update(dt);
    this._regen(dt);
    this.realPeople.update(dt);
    this.jobs.update(dt);
    this.robbery.update(dt);
    this.crashes.update(dt, { vehicles: all, player: p, audio: this.audio, onShake: (k) => { this.rig.shake = Math.max(this.rig.shake, k); }, onEject: (x, dx, dz, s) => this.peds.ejectDriver(x, dx, dz, s) });
    this.military.update(dt, { player: p, input, vehicles: all, onCrime: (k, x, z) => this.police.crime(k, x, z), camYaw: this.rig.yaw, camPitch: this.rig.pitch, weapons: this.weapons, audio: this.audio, onShake: (k) => { this.rig.shake = Math.max(this.rig.shake, k); } });
    this.rig.update(dt, input, p);
    this._gearFrame(p);
    // flying fast: stream less detail and at most one chunk per frame -> no stutters in the air
    const sky = p.state === 'foot' && (p.skydive || p.parachute) && (p.altitude || 0) > 35;   // skydiving counts as flying too
    const flying = (v && v.isAir && v.airborne && v.y > 35) || sky, high = flying && (v ? v.y : p.y) > 150;
    // high up only the low-detail world is needed (it is real geometry and looks right from the air)
    if (this.baseRadius) this.chunks.radius = high ? 0 : flying ? Math.min(this.baseRadius, 230) : this.baseRadius;
    this.chunks.maxNearPerFrame = flying ? 1 : 99;
    this.chunks.budgetMs = flying ? 3 : 6;
    const pending = this.chunks.update(focusX, focusZ);
    const LI = this._lighting(dt, focusX, focusZ);
    this.env.update(new THREE.Vector3(focusX, v ? v.y : p.y, focusZ), dt, this.camera);
    // headlights of the player's car at night
    this.carSys.update(dt, v, p.controls, LI.night, this.env.w?.rain || 0);
    this._showroom(dt);
    const hl = this.headlight;
    hl.intensity = v && !v.isHeli && (v.headOn ?? LI.night > 0.3) ? 90 * Math.max(0.35, LI.night) : 0;
    if (hl.intensity) {
      const fx = Math.sin(v.heading), fz = Math.cos(v.heading);
      hl.position.set(v.x + fx * v.T.L * 0.5, v.y + 0.8, v.z + fz * v.T.L * 0.5);
      hl.target.position.set(v.x + fx * 25, v.y, v.z + fz * 25);
    }
    this.mats.water.map.offset.x = (this.time * 0.01) % 1;
    this.audio.update(v, p.controls?.throttle || 0, input.isHeld('horn'));
    { const W = this.mats.foliage?.userData.wind; if (W) { W.uTime.value = this.time; W.uWind.value = 1 + (this.env.w?.rain || 0) * 1.6; } }   // wind in the leaves and the grass
    this.testPark.update(dt);
    try { this.ambience.update(dt, LI.night); } catch (e) { if (!this._ambErr) { this._ambErr = true; console.warn('ambience', e); } }
    this.audio.wind?.(p.state === 'foot' && p.skydive ? Math.min(1, Math.abs(p.vy) / 50) : p.state === 'foot' && p.parachute ? 0.25 : v && v.isAir && v.airborne ? Math.min(0.35, Math.abs(v.speed) / 200) : 0);
    // the jump button opens the parachute while you are falling
    const jb = this._jumpBtn ||= document.querySelector('[data-btn="jump"]');
    if (jb) { const t = p.state === 'foot' && p.skydive ? 'פתח מצנח' : 'קפיצה'; if (jb.textContent !== t) { jb.textContent = t; jb.classList.toggle('accent', t !== 'קפיצה'); } }

    // adaptive detail: shrink the streaming radius if the device struggles
    this._perfT = (this._perfT || 0) + dt;
    if (this._perfT > 2) {
      this._perfT = 0;
      if (this.fpsAvg < 26 && this.chunks.radius > 200) this.chunks.radius -= 40;
      else if (this.fpsAvg > 50 && this.chunks.radius < this.baseRadius) this.chunks.radius += 20;
    }

    const cam = this.camera.position;
    for (const veh of all) veh.setFar(veh !== v && (veh.x - cam.x) ** 2 + (veh.z - cam.z) ** 2 > 45 * 45);
    this._hud(dt, v, pending);
    this.saveTimer += dt;
    if (this.saveTimer > 20) { this.saveTimer = 0; this.save(); }
    input.endFrame();
  }

  _hud(dt, v, pending) {
    const p = this.player;
    // prompt
    const pr = $('prompt');
    // clickable action button (works with mouse, touch and keyboard)
    if (p.prompt && !(this.input.isTouch && (p.prompt.key === 'vehicle' || p.prompt.key === 'interact'))) {
      const label = p.prompt.key === 'vehicle' ? (v ? (v.isHeli ? 'צא מהמסוק' : v.isPlane ? 'צא מהמטוס' : 'צא מהרכב') : p.prompt.label || 'היכנס לרכב') : p.prompt.text + (p.prompt.seat ? ` · ${p.prompt.seat}` : '');
      const html = this.input.isTouch ? label : `<kbd>${p.prompt.key === 'vehicle' ? 'F' : 'E'}</kbd>${label}${p.prompt.key === 'vehicle' && !v ? ' · ' + p.prompt.text.replace('היכנס: ', '') : ''}`;
      if (pr.dataset.html !== html) { pr.innerHTML = html; pr.dataset.html = html; }
      pr.dataset.key = p.prompt.key;
      pr.classList.add('show');
    } else pr.classList.remove('show');
    if (p.message) { this.toast(p.message, 2); p.message = null; }
    // money, health, equipment
    $('money').textContent = fmt(this.econ.money);
    $('clock').textContent = `${this.env.clockText} · ${this.env.weatherName}`;
    $('hpFill').style.width = this.econ.health + '%';
    { const V = this.econ.vest, ab = $('armorBar') || (() => { const d = document.createElement('div'); d.id = 'armorBar'; d.innerHTML = '<i></i>'; $('hpBar').after(d); return d; })();
      ab.classList.toggle('show', !!V); if (V) ab.firstChild.style.width = Math.round(V.armor) + '%'; }
    $('hpFill').classList.toggle('low', this.econ.health < 30);
    const wid = this.econ.equipped;
    {
      // weapon HUD: rounds in the magazine / spare rounds, and a reload indicator
      const W = wid && WEAPONS[wid], inv = wid && this.econ.weapons[wid];
      const txt = !W && this.econ.gear === 'chute' && this.econ.items.parachute > 0 && p.state === 'foot' ? `🪂 מצנח × ${this.econ.items.parachute}` : W && p.state === 'foot' ? (W.mag ? `${W.name} · ${inv.mag ?? Math.min(inv.ammo, W.mag)} / ${Math.max(0, inv.ammo - (inv.mag ?? Math.min(inv.ammo, W.mag)))}${this.weapons.reloading ? ' · טוען…' : inv.mag === 0 && inv.ammo > 0 ? ' · לחץ X לטעינה' : ''}` : `${W.name} · ${inv.ammo}`) : '';
      if ($('weaponHud').textContent !== txt) $('weaponHud').textContent = txt;
      const rb = $('tReload'); if (rb) rb.classList.toggle('show', !!(W?.mag && p.state === 'foot' && inv.ammo > (inv.mag ?? 0) && (inv.mag ?? 0) < W.mag));
    }
    $('hud').classList.toggle('armed', !!wid && p.state === 'foot');
    $('hud').classList.toggle('aiming', this.rig.aimMode === 'aim');
    $('hud').classList.toggle('scoped', this.rig.aimMode === 'scope' && this.rig.scopeK > 0.6);
    // speedometer
    const sp = $('speedo');
    if (v) {
      sp.classList.add('show');
      $('speedVal').textContent = Math.round(Math.abs(v.speed) * 3.6);
      $('vehName').textContent = v.fuel != null && !v.isAir && !v.isBoat ? `${v.T.name} · ${v.T.electric ? '🔋' : '⛽'} ${Math.round(v.fuel * 100)}%${v.engineOff ? ' · מנוע כבוי' : ''}` : v.isPlane ? `גובה ${Math.round(v.y)} מ׳ · ${v.holdSpeed != null ? 'מהירות קבועה' : `מנוע ${Math.round((v.throttleSet || 0) * 100)}%`}` : v.isAir ? `${v.T.name} · גובה ${Math.round(v.y)} מ׳` : v.T.name;
      $('dmgFill').style.width = v.damage + '%';
    } else sp.classList.remove('show');
    document.body.classList.toggle('inveh', !!v);   // lifts the area name above the speedometer
    // touch controls by context
    if (this.input.isTouch) {
      const mode = v ? (v.isHeli ? 'heli' : v.isPlane ? 'plane' : 'drive') : (p.state === 'foot' || p.state === 'sitting' ? 'foot' : null);
      document.querySelectorAll('.tbtns').forEach((el) => el.classList.toggle('show', el.classList.contains(mode)));
      document.body.classList.toggle('inplane', mode === 'plane');
      $('tInteract').classList.toggle('show', !!(p.prompt?.key === 'interact' && (!v || p.prompt.drive)));
      if (p.prompt?.key === 'interact') { const t = p.prompt.text + (p.prompt.seat ? ` · ${p.prompt.seat}` : ''); if ($('tInteract').textContent !== t) $('tInteract').textContent = t; }
      $('tVehicle').classList.toggle('show', !!(p.prompt?.key === 'vehicle' || p.prompt?.alsoVehicle) && !v);   // a real boolean: toggle(x, undefined) would flip it every frame
      { const t = p.prompt?.label || 'היכנס לרכב'; if ($('tVehicle').textContent !== t) $('tVehicle').textContent = t; }
      { const t = v?.isPlane ? 'צא מהמטוס' : v?.T.tank ? 'צא מהטנק' : v?.isBoat ? 'רד מהסירה' : 'צא מהרכב'; if ($('tExit').textContent !== t) $('tExit').textContent = t; }
      $('tCannon').classList.toggle('show', !!v?.T.tank);
      $('tMissile').classList.toggle('show', !!v?.T.fighter);
      if (v?.isPlane) {
        const F = this.flight, air = v.airborne;
        const t = F.auto ? 'בטל טייס אוטומטי' : air ? 'נחיתה מסייעת' : 'המראה אוטומטית';
        if ($('tAssist')) { if ($('tAssist').textContent !== t) $('tAssist').textContent = t; $('tAssist').classList.toggle('on', !!F.auto); }
        if ($('tStab')) $('tStab').classList.toggle('on', !!F.stab);
      }
      $('tExit').classList.toggle('show', !!v && !v.isHeli && p.prompt?.key === 'vehicle');
      $('tExitHeli').classList.toggle('show', !!v && v.isHeli && p.prompt?.key === 'vehicle');
      $('runBtn').classList.toggle('on', !!p.sprint);
      $('tFire').classList.toggle('show', mode === 'foot' && p.state === 'foot');
      const fl = this.econ.equipped ? 'ירי' : 'אגרוף'; if ($('tFire').textContent !== fl) $('tFire').textContent = fl;
      { const can = !!wid && p.state === 'foot' && !WEAPONS[wid].thrown && !WEAPONS[wid].placed; $('tAim').classList.toggle('show', can); $('tAim').classList.toggle('on', !!this.aiming); const t = wid === 'nz' ? 'כוונת' : 'כוון'; if ($('tAim').textContent !== t) $('tAim').textContent = t; }
      $('joyHint').style.display = 'none';   // no instruction words on screen
    }
    // minimap
    this._mmT = (this._mmT || 0) + dt;
    if (this._mmT > 1 / 20) {
      this._mmT = 0;
      this.minimap.draw(v ? v.x : p.x, v ? v.z : p.z, v ? v.heading : p.facing, this.rig.yaw, this.gps.dest ? [{ x: this.gps.dest.x, z: this.gps.dest.z, color: '#b35cff' }] : [], this.gps.route?.points, this.landmarks());
      const ob = $('objective'), st = this.missions.objective();
      // a new objective shows for 3 seconds, then the banner goes away (the GPS keeps guiding you)
      const txt = st ? st.text : '';
      if (txt !== this._objText) { this._objText = txt; this._objUntil = performance.now() + 3000; ob.textContent = txt; }
      ob.classList.toggle('show', !!txt && performance.now() < this._objUntil);
      const gh = $('gpsHud');
      // the distance + arrow strip at the top only when flying / sailing to another country (France)
      const abroad = this.gps.dest && WG.regionInfo(Math.floor(this.gps.dest.x / 1000), Math.floor(this.gps.dest.z / 1000)).type === 'france';
      document.body.classList.toggle('navstrip', !!(abroad && v && (v.isAir || v.isBoat)));
      if (this.gps.dest) {
        const M = this.missions, px = v ? v.x : p.x, pz = v ? v.z : p.z;
        const rem = this.gps.remaining(px, pz);
        // arrival estimate from a smoothed travel speed (walking / driving floor so it never shows "forever")
        const sp = v ? Math.abs(v.speed) : Math.hypot(p.vx || 0, p.vz || 0);
        this._navSpeed = (this._navSpeed ?? sp) * 0.9 + sp * 0.1;
        const eta = rem / Math.max(this._navSpeed, v ? (v.isAir ? 40 : 9) : 1.6);
        const etaTxt = eta < 60 ? `${Math.max(1, Math.round(eta / 10) * 10)} שנ׳` : `${Math.round(eta / 60)} דק׳`;
        gh.querySelector('.gdist').textContent = rem >= 1000 ? `${(rem / 1000).toFixed(1)} ק״מ` : `${Math.round(rem / 10) * 10} מ׳`;
        gh.querySelector('.geta').textContent = `· ${etaTxt}`;
        gh.querySelector('.gname').textContent = `${this.gps.dest.name || 'יעד'}${M.timer !== null ? ` · נשארו ${Math.ceil(M.timer)} שנ׳` : ''}`;
        // arrow: direction of the route ahead relative to where the camera looks
        const aim = this.gps.aimPoint(px, pz);
        this.camera.getWorldDirection(_navDir);
        let rel = Math.atan2(aim[0] - px, aim[1] - pz) - Math.atan2(_navDir.x, _navDir.z);
        rel = Math.atan2(Math.sin(rel), Math.cos(rel));
        gh.querySelector('.garrow svg').style.transform = `rotate(${-rel}rad)`;
        gh.classList.add('show'); document.body.classList.add('navon');
      } else { gh.classList.remove('show'); document.body.classList.remove('navon'); }
    }
    // district name
    this._dT = (this._dT || 0) + dt;
    if (this._dT > 0.5) {
      this._dT = 0;
      const d = districtAt(v ? v.x : p.x, v ? v.z : p.z);
      // "where am I": the nearest named place within 70 m, otherwise the district — always under the minimap
      const hx = v ? v.x : p.x, hz = v ? v.z : p.z;
      let near = null, nd = 70;
      for (const L of this.landmarks()) { const dd = Math.hypot(L.x - hx, L.z - hz); if (dd < nd) { nd = dd; near = L; } }
      // inside a shop / building: its own name, never the name of a place next door
      let inside = null;
      for (const L of this.interiors.loaded.values()) { const b = L.b; if (b.sign && Math.abs(hx - b.x) < b.w / 2 && Math.abs(hz - b.z) < b.d / 2) { inside = b; break; } }
      const here = inside ? `🏬 ${inside.sign}` : near ? `${near.icon} ${near.short}` : `📍 ${d}`;
      if ($('here').textContent !== here) $('here').textContent = here;
      if (d !== this.lastDistrict) {
        this.lastDistrict = d;
        // no big area-name banner in the middle of the screen any more (the place name stays under the minimap)
      }
      if (this.settings.showFps) $('fps').textContent = `${Math.round(this.fpsAvg)} FPS · ${this.traffic.cars.length} רכבים · ${this.peds.peds.length} אנשים · ${this.chunks.near.size}/${this.chunks.far.size} אזורים${pending ? ' · טוען...' : ''} · (${Math.round(p.x)}, ${Math.round(p.z)})`;
    }
  }

  _lights() {
    this._lightT = (this._lightT || 0) - 1;
    if (this._lightT > 0) return;
    this._lightT = 10;
    this.chunks.updateLights(this.time, lightState);
  }
}

const game = new Game();
window.__game = game; // handy for debugging and automated tests
window.__wg = WG;
game.load().catch((e) => {
  console.error(e);
  $('loadText').textContent = 'שגיאה בטעינה: ' + e.message;
});
