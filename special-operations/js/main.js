// SPECIAL OPERATIONS - game shell: loading, menu (a slow cinematic camera over the base), briefing, missions,
// the per-frame loop, squad orders, pause / result screens, progression saved in the browser.
import * as THREE from 'three';
import { Sky } from './world/sky.js';
import { World } from './world/world.js';
import { heightAt, PLACES } from './world/terrain.js';
import { setTexQuality, setAniso } from './world/textures.js';
import { spinHeli } from './world/props.js';
import { Physics } from './core/physics.js';
import { Input } from './core/input.js';
import { Audio } from './core/audio.js';
import { Post } from './render/post.js';
import { ViewModel } from './player/viewmodel.js';
import { Player } from './player/player.js';
import { Ballistics } from './game/ballistics.js';
import { FX } from './game/fx.js';
import { Radio } from './game/radio.js';
import { MISSION_CLASSES } from './game/missions.js';
import { Film } from './game/ops.js';
import { Nav } from './ai/nav.js';
import { HUD } from './ui/hud.js';
import { Menu, UNIFORMS } from './ui/menu.js';
import { Touch } from './ui/touch.js';
import { Armory } from './ui/armory.js';
import { Grenades } from './game/grenades.js';
import { Doors } from './game/doors.js';
import { ContactShadows } from './render/contact.js';
import { Vehicles } from './game/vehicles.js';
import { Minimap } from './ui/minimap.js';
import { loadAvatar, loadClips } from './people/loader.js';
import { WEAPONS, buildWeapon } from './game/weapons.js';
import { Medic } from './game/medic.js';
import { Human } from './people/human.js';

const $ = (id) => document.getElementById(id);
const store = { get(k) { try { return localStorage.getItem(k); } catch { return null; } }, set(k, v) { try { localStorage.setItem(k, v); } catch {} } };
const SKEY = 'specops_settings_v1', PKEY = 'specops_progress_v1';
// what the team answers to each order (a different line each time)
const ORDER_LINES = {
  follow: ['עוקבים אחריך.', 'איתך.', 'זזים אחריך, מכסים את הגב.', 'בעקבותיך.'],
  hold: ['עומדים. מחזיקים עמדה.', 'מחכים כאן.', 'נשארים במקום, מאבטחים.'],
  move: ['זזים לנקודה.', 'קיבלתי, מתקדמים.', 'בדרך לשם.'],
  regroup: ['מתכנסים אליך!', 'מעגל סביבך, מאבטחים.', 'אליך, כולם!'],
  back: ['חוזרים אליך!', 'בדרך אליך, רצים.', 'קיבלתי, חוזרים.'],
  attack: ['תוקפים! קדימה!', 'יאללה, מסתערים!', 'הולכים עליהם!'],
};

const _fr = new THREE.Frustum(), _pm = new THREE.Matrix4();
class Game {
  constructor() {
    this.settings = { quality: (matchMedia('(pointer: coarse)').matches ? 'medium' : 'high'), sens: 1, vol: 0.8, voice: true, fov: 72, ...JSON.parse(store.get(SKEY) || '{}') };
    const P = JSON.parse(store.get(PKEY) || '{}');
    this.progress = { xp: 0, done: {}, unlocks: {}, ...P };
    this.loadout = { primary: 'carbine', optic: 'reddot', secondary: 'pistol', uniform: 'acu', ...(P.loadout || {}) };
    this.state = 'loading'; this.time = 0; this.actors = []; this.agents = []; this.flags = {}; this.stats = { kills: 0 };
    this.init().catch((e) => { console.error(e); $('loadText').textContent = 'שגיאה בטעינה: ' + e.message; });
  }
  saveSettings() { store.set(SKEY, JSON.stringify(this.settings)); this.audio.setVolume(this.settings.vol); }
  saveProgress() { this.progress.loadout = this.loadout; store.set(PKEY, JSON.stringify(this.progress)); }
  async step(pct, text) { $('loadFill').style.width = pct + '%'; $('loadText').textContent = text; await new Promise((r) => setTimeout(r, 20)); }
  async init() {
    const q = this.quality = window.__test ? 'low' : this.settings.quality;
    const canvas = $('view');
    this.renderer = new THREE.WebGLRenderer({ canvas, antialias: false, powerPreference: 'high-performance', stencil: false });
    this.touchDev = matchMedia('(pointer: coarse)').matches;
    // sharp on phones too: a phone screen is small and dense, under ~2x its pixels the picture looks soft
    this.prMax = Math.min(devicePixelRatio, q === 'ultra' ? 2.5 : q === 'high' ? 2 : q === 'low' ? 1.25 : this.touchDev ? 2 : 1.5); this.pr = this.prMax;
    this.renderer.setPixelRatio(this.pr);
    this.renderer.setSize(innerWidth, innerHeight);
    this.renderer.shadowMap.enabled = true; this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.scene = new THREE.Scene();
    this.camera = new THREE.PerspectiveCamera(72, innerWidth / innerHeight, 0.05, 6000);
    this.vmScene = new THREE.Scene(); this.vmCamera = new THREE.PerspectiveCamera(52, innerWidth / innerHeight, 0.01, 10);
    this.physics = new Physics(heightAt);
    this.audio = new Audio(); this.audio.vol = this.settings.vol; this.audio.voiceOn = this.settings.voice;
    this.input = new Input(canvas);
    setTexQuality(q); setAniso(this.renderer.capabilities.getMaxAnisotropy());
    await this.step(8, 'מייצר טקסטורות ושטח...');
    this.sky = new Sky(this.scene, this.renderer); this.sky.setShadowQuality(q);
    this.world = new World(this);
    await this.step(18, 'בונה את בסיס גדעון ואת כפר סאחל...');
    this.world.build(q);
    this.sky.set('morning');
    await this.step(45, 'מחשב רשת ניווט...');
    this.nav = new Nav(this.physics);
    await this.step(55, 'טוען דמויות אמיתיות ואנימציות...');
    let n = 0; const avatars = ['Military_Male_01', 'Male_Adult_04', 'Male_Adult_05', 'Male_Adult_06', 'Male_Adult_08', 'Male_Adult_14', 'Male_Adult_01', 'Male_Adult_02', 'Male_Adult_03', 'Male_Adult_09', 'Male_Adult_10', 'Male_Adult_12', 'Business_Male_01'];
    await Promise.all([loadClips(), ...avatars.map((a) => loadAvatar(a).then(() => this.step(55 + (++n / avatars.length) * 35, `טוען דמויות... ${n}/${avatars.length}`)))]);
    this.post = new Post(this.renderer, this.scene, this.camera, this.vmScene, this.vmCamera); this.post.setQuality(q);
    this.vm = new ViewModel(this); await this.vm.init(this.loadout);
    for (const id of Object.keys(WEAPONS)) this.vm.addWeapon(id, this.loadout);
    this.applyUniform();
    this.player = new Player(this);
    this.playerProxy = { isPlayer: true, team: 'blue', pos: this.player.pos, get dead() { return G.player.dead; }, chest: (o = new THREE.Vector3()) => o.set(this.player.pos.x, this.player.pos.y + this.player.eye - 0.35, this.player.pos.z), get speed() { return G.player.hSpeed; } };
    const G = this;
    this.ballistics = new Ballistics(this); this.fx = new FX(this.scene); this.fx.cam = this.camera; this.fx.groundAt = (x, z, y) => this.physics.groundAt(x, z, y); this.radio = new Radio(this); this.hud = new HUD(this); this.film = new Film(this);
    this.menu = new Menu(this); this.touch = new Touch(this); this.armory = new Armory(this); this.grenades = new Grenades(this); this.doors = new Doors(this); this.contact = new ContactShadows(this);
    this.vehicles = new Vehicles(this); this.vehicles.initWorld(); this.medic = new Medic(this);
    this.minimap = new Minimap(this); this.minimap.build();
    this.uiSounds();
    $('howGo').onclick = () => this.showHowTo(false);
    $('pHelp').onclick = () => { $('pause').classList.remove('show'); window.speechSynthesis?.resume(); this.showHowTo(true); };
    this.toast = (t, s) => this.hud.toast(t, s);
    await this.step(100, 'מוכן.');
    addEventListener('resize', () => this.resize());
    this.input.onLock = (l) => { if (!l && this.state === 'playing' && !this.armoryOpen) this.pause(true); };   // (the armoury list frees the mouse on purpose)
    $('pResume').onclick = () => this.pause(false); $('pRestart').onclick = () => { this.pause(false, true); this.startMission(this.missionDef, this.missionRole); }; $('pQuit').onclick = () => this.toMenu();
    $('clickToPlay').onclick = () => { $('clickToPlay').classList.remove('show'); this.input.lock(); };
    $('rMenu').onclick = () => this.toMenu(); $('rRetry').onclick = () => { $('result').classList.remove('show'); this.startMission(this.missionDef, this.missionRole); };
    $('rNext').onclick = () => { $('result').classList.remove('show'); this.toMenu(); };
    addEventListener('keydown', (e) => { if (e.code === 'Escape' && this.state === 'paused' && !this.input.locked) { /* stays paused */ } });
    $('loading').classList.remove('show');
    this.state = 'menu'; this.menu.show(); this.menuCam = 0;
    this.last = performance.now();
    if (!window.__noLoop) this.loop();
  }
  // every button and choice in the menus answers with its own click
  uiSounds() {
    const A = this.audio;
    document.addEventListener('pointerdown', () => A.init(), { capture: true, passive: true });
    document.addEventListener('click', (e) => {
      const t = e.target.closest?.('button, .mission, .lo-opt, .role, select, input, #orders > div'); if (!t || t.closest('#touch')) return;
      A.init();
      const id = t.id || '', cl = t.classList;
      if (cl.contains('locked')) A.ui('error');
      else if (id === 'bStart' || id === 'howGo' || id === 'rRetry' || id === 'pRestart') A.ui('start');
      else if (id === 'bBack' || id === 'pQuit' || id === 'rMenu' || id === 'pResume') A.ui('back');
      else if (cl.contains('lo-opt')) A.ui('equip');
      else if (cl.contains('mission') || cl.contains('role') || cl.contains('primary')) A.ui('select');
      else if (t.tagName === 'INPUT' || t.tagName === 'SELECT') A.ui('toggle');
      else A.ui('click');
    }, { capture: true });
  }
  resize() { this.renderer.setSize(innerWidth, innerHeight); for (const c of [this.camera, this.vmCamera]) { c.aspect = innerWidth / innerHeight; c.updateProjectionMatrix(); } this.post.setSize(innerWidth, innerHeight); }
  applyUniform() {
    const tint = UNIFORMS[this.loadout.uniform]?.[1] ?? 0xffffff;
    this.vm.model?.traverse((o) => { if (o.isSkinnedMesh) o.material.color.setHex(tint); });
  }
  // zoom the view (two-finger pinch on a phone, + / - on a keyboard): 1x to 4x, on top of the scope
  get scoped() { const P = this.player; return P.ads && P.W?.type === 'sniper' && !P.vehicle; }
  zoomNow() { return this.player.vehicle ? this.vehicles.camZoom : this.scoped ? (this.player.scopeMag || 6) / 6 : this.player.zoomMul || 1; }
  // the sniper scope: every + / - (key, wheel, button) is 4 more / less magnification, up to x42
  stepZoom(dir) {
    if (this.scoped && !this.player.vehicle) { const m = this.player.scopeMag || 6; return this.setZoom((dir > 0 ? Math.min(42, m + 4) : Math.max(3, m - 4)) / 6); }
    this.setZoom(this.zoomNow() * (dir > 0 ? 1.4 : 1 / 1.4));
  }
  setZoom(z) {
    // in the sniper scope: the scope's own magnification ×3 – ×42
    if (this.scoped) { const P = this.player, old = P.scopeMag; P.scopeMag = THREE.MathUtils.clamp(z * 6, 3, 42); if (Math.abs(P.scopeMag - old) > 0.05) { this.hud.zoom?.(1, '×' + Math.round(P.scopeMag)); this.audio.click?.(2400, 0.15); } return; }
    if (this.player.vehicle) { this.vehicles.setCamZoom(z); return; }
    const P = this.player, old = P.zoomMul || 1; P.zoomMul = THREE.MathUtils.clamp(z, 0.4, 2);   // 0.4–0.95: third person · 1–2: closer
    if (Math.abs(P.zoomMul - old) > 0.01) this.hud.zoom?.(P.zoomMul);
  }
  loadoutFor(role) {
    if (role === 'operator') return { primary: this.loadout.primary, third: 'sniper', secondary: 'pistol' };
    if (role === 'sniper') return { primary: 'sniper', secondary: 'pistol' };
    return { primary: this.loadout.primary, secondary: 'pistol' };
  }
  // -------------------------------------------------------------------------------------------- missions
  // your own soldier, seen when you pinch out to the camera behind you: walks, crouches and aims where you aim
  updateTpBody(dt) {
    // shown only once the camera is well clear of his head (close up, his helmet filled the middle of the screen)
    const P = this.player, camD = P.eyeW ? this.camera.position.distanceTo(P.eyeW) : 0, on = this.tpOn = P.tpD > 0.3 && camD > 1.1 && !P.vehicle && !P.dead && this.state === 'playing';
    if (on && !this.tpBody && !this.tpLoading) {
      this.tpLoading = true; const h = new Human(this, { body: 'Military_Male_01', weapon: P.cur, team: 'blue', hp: 100 }); h.noCollide = true; h.silent = true; h.wid = P.cur;
      h.load().then(() => { this.tpBody = h; }).catch(() => h.dispose()).finally(() => { this.tpLoading = false; });
    }
    const h = this.tpBody; if (!h) return;
    h.setVisible(on); if (!on) return;
    if (h.wid !== P.cur) { h.wid = P.cur; if (h.gun) h.gun.group.removeFromParent(); h.gun = buildWeapon(P.cur, false, { fde: true }); this.scene.add(h.gun.group); }
    h.wish.set(P.vel.x, 0, P.vel.z); h.vel.copy(h.wish);
    h.pos.set(P.pos.x - h.vel.x * dt, P.pos.y, P.pos.z - h.vel.z * dt);
    const f = new THREE.Vector3(0, 0, -1).applyQuaternion(this.camera.quaternion);
    h.aimAt = (h._aim ||= new THREE.Vector3()).copy(P.eyeW).addScaledVector(f, 40);
    h.wantCrouch = P.stance > 0;
    // down, wounded: the body on the ground (you see yourself lying there, and the medic beside you)
    if (P.downed && !h.downed) { h.downed = true; h.downT = 0; h.downPool = false; h.yaw = P.yaw + Math.PI; }
    if (!P.downed && h.downed) { h.downed = false; h.root.rotation.set(0, h.yaw, 0); }
    if (h.downed) { h.aimAt = null; h.wish.set(0, 0, 0); h.vel.set(0, 0, 0); h.pos.copy(P.pos); }
    h.update(dt, false);
  }
  clearMission() {
    if (this.film?.on) { this.film.onEnd = null; this.film.finish(null, true); }
    if (this.squadsOpen) this.squadsMenu(false);
    if (this.hud) { this.hud.resetAway(); this.hud.prompt(''); }
    if (this.tpBody) this.tpBody.setVisible(false);
    this.vehicles?.forceOut(true); this.medic?.end(); this.player.downed = false;
    for (const a of this.agents) if (a.glint) this.scene.remove(a.glint);
    for (const a of this.actors) a.dispose(); this.actors = []; this.agents = [];
    this.vehicles?.reset(); this.teamMarker = null;
    if (this.mission?.heli) this.scene.remove(this.mission.heli); this.mission?.heliSnd?.stop(); this.mission?.dispose?.(); this.grenades?.clear(); this.shake = 0;
    this.mission = null; this.leader = null; this.commander = false; this.leadHeading = null; this.leadVel = null; this._lp = null; this.radio.clear(); this.ballistics.list = []; this.flags = {};
  }
  async startMission(def, role) {
    this.clearMission(); this.audio.init(); this.menu.hide();
    this.missionDef = def; this.missionRole = role; this.state = 'starting';
    $('loading').classList.add('show'); await this.step(30, `${def.title} — מכין את המשימה...`);
    this.player.zero = 300; this.stats = { kills: 0, t0: this.time };
    this.vm.addWeapon(this.loadoutFor(role).primary, this.loadout);
    // the open world is a quiet one: no talk on the radio, no briefings or films, no mission text - you and your
    // men, the town and the enemy
    this.quiet = !!def.sandbox;
    const M = this.mission = new MISSION_CLASSES[def.id](this, def, role);
    await M.start();
    this.vm.equip(this.player.cur);
    this.applyUniform();
    // every shader built while the loading screen is still up (not in the first seconds of play: freezes and
    // half-drawn frames - the "broken" picture at the start). At most a few seconds, then go anyway
    await this.step(96, 'מכין גרפיקה…');
    await Promise.race([this.warmShaders(), new Promise((r) => setTimeout(r, window.__test ? 4000 : 9000))]);
    await this.step(100, 'מוכן.');
    $('loading').classList.remove('show'); this.hud.show(true);
    if (!this.quiet) { this.hud.cine(true, def.title, def.timeName); setTimeout(() => this.hud.cine(false), 4200); }
    this.playerActive = true; this.state = 'playing'; this.playT = 0;
    if (!window.__test && !this.quiet) this.showHowTo(true);
  }
  // stutter fix: a material seen for the first time makes the GPU build its shader right then (a hitch while you run).
  // Build them all now, hidden things and effects included, in the background where the browser allows it
  warmShaders() {
    if (this._warming) { this._warmAgain = true; return this._warmP || Promise.resolve(); }
    let done = Promise.resolve();
    const R = this.renderer, S = this.scene, hidden = [], tmp = [], fx = this.fx;
    try {
      // not the lights: the number of lights is part of every shader - with the hidden ones on, all of them were built
      // for a lighting that is never there, and built again for real in the first frame of play
      S.traverse((o) => { if (!o.visible && !o.isLight) { hidden.push(o); o.visible = true; } });
      // one of every effect that is only made when it happens (the first shot, shell, flash, wound, grenade...):
      // otherwise each one builds its shader the first time - a hitch at the worst moment, in the middle of a fight
      const at = (x) => { x.position.copy(this.camera.position); x.position.y -= 0.5; S.add(x); tmp.push(x); };
      if (fx?.trGeo) for (const m of [fx.trMat, fx.trMat2]) if (m) at(new THREE.Mesh(fx.trGeo, m));
      if (fx?.shellMat) at(new THREE.Mesh(fx.shellGeo, fx.shellMat));
      if (fx?.flashMat) at(new THREE.Sprite(fx.flashMat));
      if (fx?.woundMat) at(new THREE.Mesh(fx.woundGeo || new THREE.PlaneGeometry(0.1, 0.1), fx.woundMat));
      for (const m of this.grenades?.warmMats?.() || []) at(m);
      for (const m of this.medic?.warmMats?.() || []) at(m);
      // the textures sent to the GPU now too (else in the first frame that shows them)
      if (R.initTexture) { const seen = new Set(), up = (m) => { for (const k of ['map', 'normalMap', 'roughnessMap', 'metalnessMap', 'aoMap', 'emissiveMap', 'alphaMap', 'bumpMap']) { const t = m?.[k]; if (t && !seen.has(t)) { seen.add(t); try { R.initTexture(t); } catch (e) {} } } };
        for (const sc of [S, this.vmScene]) sc.traverse((o) => { if (o.material) for (const m of [o.material].flat()) up(m); }); }
      const vmHidden = []; this.vm?.prepNade?.(); this.vmScene.traverse((o) => { if (!o.visible) { vmHidden.push(o); o.visible = true; } });
      // built for where the game really draws: into the post-processing buffer (linear colour, no tone mapping at this
      // stage) - built for the screen instead, every shader was made a second time in play, at the first shot / hit
      const rt0 = R.getRenderTarget(); R.setRenderTarget(this.post?.composer?.readBuffer || null);
      const p = R.compileAsync ? Promise.all([R.compileAsync(S, this.camera), R.compileAsync(this.vmScene, this.vmCamera)]) : (R.compile(S, this.camera), R.compile(this.vmScene, this.vmCamera), Promise.resolve());
      R.setRenderTarget(rt0);
      // the first time (loading, behind the loading screen): one real frame through the whole chain, with all of it
      // shown - the exact state every material is drawn in, so nothing is left to build later
      if (!this._warmedFull && this.post) { this._warmedFull = true; try { this.post.render(0); } catch (e) {} }
      for (const o of vmHidden) o.visible = false;
      this._warming = true;
      done = p.catch(() => {}).finally(() => { this._warming = false; if (this._warmAgain) { this._warmAgain = false; setTimeout(() => this.warmShaders(), 500); } });
    } catch (e) { this._warming = false; }
    for (const o of hidden) o.visible = false; for (const x of tmp) S.remove(x);
    return (this._warmP = done);
  }
  // the "how to play" card: what this mission is about, step by step, for touch or keyboard
  showHowTo(on) {
    if (!on) { $('howto').classList.remove('show'); if (this.state === 'howto') { this.state = 'playing'; this.input.lock(); } const O = this.mission?.ops; if (O?.pendingIntro) { O.pendingIntro = false; O.intro(); } return; }
    const d = this.missionDef, H = d?.howto; if (!H) { this.input.lock(); return; }
    const t = this.input.touch ? 0 : 1, pick = (x) => Array.isArray(x) ? x[t] : x;
    $('howTitle').textContent = d.title + ' — מה עושים כאן';
    $('howGoal').textContent = H.goal;
    $('howSteps').innerHTML = H.steps.map((x) => `<li>${pick(x)}</li>`).join('');
    $('howKeys').innerHTML = t ? '<span><b>Esc</b> — עצירה ורשימת כל המקשים</span>' : '<span><b>❚❚</b> למעלה עוצר את המשחק · שם גם "איך משחקים" — ההסבר הזה שוב</span>';
    this.input.unlock(); this.state = 'howto'; $('howto').classList.add('show');
  }
  missionEnd(win, why) {
    const G = this, d = this.missionDef, s = this.player;
    setTimeout(() => {
      if (this.state !== 'playing') return;
      this.state = 'result'; this.input.unlock(); this.hud.show(false);
      let xp = 0;
      if (win) { xp = 300 + s.kills * 25 + Math.round(s.hits / Math.max(1, s.shots) * 200); this.progress.xp += xp; this.progress.done[d.id] = true; if (d.id === 'hawk') this.progress.unlocks.tavor = true; if (d.id === 'dawn') this.progress.unlocks.dmr = true; this.saveProgress(); }
      $('rTitle').textContent = win ? 'המשימה הושלמה' : 'המשימה נכשלה';
      $('rText').textContent = why;
      const mins = Math.floor((this.time - this.stats.t0) / 60), secs = Math.floor((this.time - this.stats.t0) % 60);
      $('rStats').innerHTML = `זמן: ${mins}:${String(secs).padStart(2, '0')}<br>חיסולים: ${s.kills}<br>דיוק: ${s.shots ? Math.round(s.hits / s.shots * 100) : 0}% (${s.hits}/${s.shots})${win ? `<br>XP: +${xp}${d.id === 'hawk' ? '<br>נפתח: רובה תבור X95' : d.id === 'dawn' ? '<br>נפתח: רובה SR-25' : ''}` : ''}`;
      $('rNext').style.display = win ? '' : 'none';
      $('result').classList.add('show');
    }, win ? 1500 : 2500);
  }
  onPlayerDeath() { if (this.mission?.onPlayerDown?.()) return; this.hud.toast('נפגעת', 'המשימה נכשלה', 4); this.mission?.fail('נפגעת אנושות.'); }
  // test helper: a free camera view of the world (tests/shot.mjs)
  look(x, y, z, tx, ty, tz, time) { if (time) this.sky.set(time); this.state = 'look'; this.menu.hide(); this.vm.root.visible = false; this.camera.position.set(x, y, z); this.camera.lookAt(tx, ty, tz); this.sky.update(0, this.camera.position); this.render(0); }
  toMenu() { this.clearMission(); this.state = 'menu'; this.hud.show(false); ['pause', 'result', 'howto'].forEach((i) => $(i).classList.remove('show')); this.input.unlock(); this.sky.set('morning'); this.menu.show(); }
  pause(on, silent) {
    if (on) { if (this.state !== 'playing') return; this.state = 'paused'; $('pause').classList.add('show'); window.speechSynthesis?.pause(); }
    else { $('pause').classList.remove('show'); if (this.state === 'paused') this.state = 'playing'; window.speechSynthesis?.resume(); if (!silent) this.input.lock(); }
  }
  // -------------------------------------------------------------------------------------------- shared helpers
  alertNoise(p, radius, src) { for (const a of this.agents) if (a.team === 'red' && a !== src) a.hear(p, radius); }
  leaderPos() { return this.leader ? this.leader.pos : this.player.pos; }
  leaderYaw() { return this.leader ? this.leader.h.yaw + Math.PI : this.player.yaw; }
  leaderSpeed() { return this.leader ? this.leader.h.speed : this.player.vehicle ? 0 : this.player.hSpeed; }
  leaderStance() { return this.leader ? (this.leader.stance === 'crouch' ? 1 : 0) : this.player.stance; }
  // squad orders (commander): T opens the menu, 1-5 picks
  // the squads menu (Y / the "צוותים" button): choose a squad at the base and how it comes to you
  squadsMenu(open) {
    const M = this.mission; if (open && !M?.reserves) { this.hud.toast('אין חוליות במשימה הזו', 'יש חוליות בעולם הפתוח ובמשחק החופשי', 2); return; }
    this.squadsOpen = open; if (open && this.ordersOpen) { this.ordersOpen = false; this.hud.orders(false); }
    this.hud.squads(open, M?.reserves || [], (k) => this.pickSquad(k));
  }
  pickSquad(k) {
    const M = this.mission; if (!k) { this.squadsMenu(false); return; }
    if (k >= 100) { const g = M?.reserves?.[k - 100]; this.audio.ui('order'); if (g) M.dismissSquad(g); this.squadsMenu(false); return; }   // this squad leaves you
    const g = M?.reserves?.[Math.floor((k - 1) / 2)]; this.audio.ui('order');
    if (g && !M.sendSquad(g, (k - 1) % 2 === 0)) this.hud.toast(g.joined ? `חוליית ${g.name} כבר איתך` : g.coming ? `חוליית ${g.name} כבר בדרך` : 'אין לוחמים בחוליה', '', 1.8);
    this.squadsMenu(false);
  }
  orders() {
    const I = this.input, M = this.mission; if (!M) return;
    if (I.hit('KeyY')) this.squadsMenu(!this.squadsOpen);
    if (this.squadsOpen) { const k = ['Digit0', 'Digit1', 'Digit2', 'Digit3', 'Digit4', 'Digit5', 'Digit6', 'Escape'].findIndex((c) => I.hit(c)); if (k >= 0) this.pickSquad(k === 7 ? 0 : k); return; }
    if (I.hit('KeyT') && (this.commander || M.def.free)) { this.ordersOpen = !this.ordersOpen; this.hud.orders(this.ordersOpen); }
    if (!this.ordersOpen) return;
    // in free roam the team was off duty: an order brings them in
    if (M.def.free) for (const a of M.team) if (a.roam) { a.roam = false; a.h.gesture = null; }
    const team = M.team.filter((a) => !a.dead && !a.offTeam && !a.roam);
    const pick = ['Digit1', 'Digit2', 'Digit3', 'Digit4', 'Digit5', 'Digit6', 'Digit7', 'Digit8', 'Digit9'].findIndex((k) => I.hit(k)); if (pick < 0) return;
    this.ordersOpen = false; this.hud.orders(false);
    this.audio.ui('order');
    const say = (k) => { const a = team.find((t) => !t.dead); if (a) this.radio.say(a.who, ORDER_LINES[k][Math.floor(Math.random() * ORDER_LINES[k].length)], { local: a.pos.distanceTo(this.player.pos) < 12 }); };
    if (pick === 8) { if (M.callReserve) M.callReserve(); else this.hud.toast('אין תגבורת במשימה הזו', '', 1.8); return; }
    if (!team.length) { this.hud.toast('אין צוות זמין', '', 1.5); return; }
    const V = this.vehicles, P = this.player;
    // orders that send them somewhere get them out of a vehicle first
    const out = () => { for (const a of team) { if (a.seatedIn) V.unseat(a); if (a.board) { a.board.seat.res = null; a.board = null; } a.breach = null; a.returning = false; a.script = null; } };
    this.teamMarker = null;
    if (pick === 0) { team.forEach((a) => { a.order = 'follow'; a.script = null; a.returning = false; }); say('follow'); }
    if (pick === 1) { out(); team.forEach((a) => { a.order = 'hold'; a.holdAt = { x: a.pos.x, z: a.pos.z }; a.holdRun = false; a.holdFace = null; a.stop(); }); say('hold'); }
    if (pick === 2 && P.vehicle && V.pSeat) {   // riding: mark where the driver should go
      const c = this.camera, d = new THREE.Vector3(0, 0, -1).applyQuaternion(c.quaternion), h = this.physics.ray(c.position.x, c.position.y, c.position.z, d.x, d.y, d.z, 400, P.vehicle.box);
      const p = c.position.clone().addScaledVector(d, h ? h.t - 1 : 150); this.teamMarker = { x: p.x, z: p.z, t: this.time + 120 }; if (P.vehicle.ai) { P.vehicle.ai.path = null; if (P.vehicle.ai.mode === 'arrived') P.vehicle.ai.mode = 'drive'; } say('move'); return;
    }
    if (pick === 2) {
      const c = this.camera, d = new THREE.Vector3(0, 0, -1).applyQuaternion(c.quaternion), h = this.physics.ray(c.position.x, c.position.y, c.position.z, d.x, d.y, d.z, 200);
      const p = c.position.clone().addScaledVector(d, h ? h.t - 1 : 30);
      out(); team.forEach((a) => { a.order = 'move'; a.moveTo = { x: p.x, z: p.z }; a.goal = null; }); say('move');
      this.teamMarker = { x: p.x, z: p.z, t: this.time + 20 };
    }
    if (pick === 3) {   // a tight ring around you, facing out
      out(); const n = team.length;
      team.forEach((a, i) => { const ang = P.yaw + Math.PI + (i + 0.5) / n * Math.PI * 2, r = 2.4; a.order = 'hold'; a.holdAt = { x: P.pos.x - Math.sin(ang) * r, z: P.pos.z - Math.cos(ang) * r }; a.holdRun = true; a.holdFace = Math.atan2(-Math.sin(ang), -Math.cos(ang)); a.goal = null; });
      say('regroup');
    }
    if (pick === 4) {   // everyone to me: every soldier with you drops what he is doing and comes back (from far away: a short trip, he arrives behind you)
      const all = M.team.filter((a) => !a.dead && !a.offTeam), cp = this.camera.position, fwd = new THREE.Vector3(0, 0, -1).applyQuaternion(this.camera.quaternion);
      all.forEach((a, i) => {
        a.roam = false; a.h.gesture = null; if (a.board) { a.board.seat.res = null; a.board = null; }
        a.order = 'follow'; a.script = null; a.breach = null; a.moveTo = null; a.huntOp = null; a.prey = null; a.holdAt = null; a.returning = true; a.goal = null; a.path = null; a.settled = null;
        const d = a.pos.distanceTo(P.pos), seen = fwd.dot(a.pos.clone().sub(cp).normalize()) > 0.5;
        if (d > 140 && !seen) { if (a.seatedIn && a.seatedIn !== P.vehicle) V.unseat(a, true); if (!a.seatedIn) { const b = P.yaw + Math.PI + (i % 5 - 2) * 0.12, r = 26 + Math.floor(i / 5) * 3; a.h.setPos(P.pos.x - Math.sin(b) * r, P.pos.z - Math.cos(b) * r, b); } }
        else if (a.seatedIn && a.seatedIn !== P.vehicle) V.unseat(a, true);
      });
      if (this.breachOp) this.breachOp = null;
      say('back');
    }
    if (pick === 5) { out(); const op = M.ops?.active?.hunt; team.forEach((a) => { if (op) { a.order = 'hunt'; a.huntOp = op; a.prey = null; } else a.order = 'attack'; }); say('attack'); }
    if (pick === 6 && this.doors.nearestShut(P.pos, 25)) {   // a shut door in the town: they stack on it, kick it in and go through
      out(); const d = this.doors.nearestShut(P.pos, 25), side = ((P.pos.x - d.x) * d.nx + (P.pos.z - d.z) * d.nz) >= 0 ? 1 : -1;
      team.forEach((a, i) => { const k = (i % 2 ? 1 : -1) * (0.9 + Math.floor(i / 2) * 0.7); a.order = 'move'; a.moveTo = { x: d.x + d.nx * side * 1.2 + d.ux * k, z: d.z + d.nz * side * 1.2 + d.uz * k }; a.goal = null; });
      this.doorOp = { d, team, side, t0: this.time }; this.radio.say(team[0].who, 'נערמים על הדלת.');
      return;
    }
    if (pick === 6) {
      out();
      const houses = this.world.vill.compounds.flatMap((c) => c.houses), P = this.player.pos;
      const H = houses.reduce((b, h) => (!b || Math.hypot(h.door.x - P.x, h.door.z - P.z) < Math.hypot(b.door.x - P.x, b.door.z - P.z) ? h : b), null);
      const sp = (t) => this.radio.say(team[0].who, t);
      if (!H || Math.hypot(H.door.x - P.x, H.door.z - P.z) > 30) { sp('אין דלת קרובה לפריצה.'); return; }
      const B = { door: H.door, team, phase: 'stack', ready: new Set(), t0: 0 };
      team.forEach((a) => { a.order = 'breach'; a.breach = B; a.goal = null; }); sp('נערמים על הדלת.');
      this.breachOp = B;
    }
    if (pick === 7) V.callDriver();
  }
  updateBreach() {
    // a town door: the first one to reach it kicks it in, then in they go (and clear it, in an operation)
    const O = this.doorOp;
    if (O) {
      const alive = O.team.filter((a) => !a.dead), d = O.d;
      const at = alive.find((a) => Math.hypot(a.pos.x - d.x, a.pos.z - d.z) < 2.8 && Math.abs(a.pos.y - d.y) < 1.5);
      if (!d.open && (at || this.time - O.t0 > 25) && alive.length) this.doors.breach(d, (at || alive[0]).pos, 'kick', at || alive[0]);
      if (d.open || !alive.length) {
        const op = this.mission?.ops?.active?.hunt, ix = d.x - d.nx * O.side * 3, iz = d.z - d.nz * O.side * 3;
        alive.forEach((a, i) => { if (op) { a.order = 'hunt'; a.huntOp = op; a.prey = null; } else { a.order = 'move'; a.moveTo = { x: ix + (i % 3 - 1) * 0.8, z: iz + Math.floor(i / 3) * 0.8 }; a.goal = null; } });
        this.doorOp = null;
      }
    }
    const B = this.breachOp; if (!B) return;
    const alive = B.team.filter((a) => !a.dead);
    if (B.phase === 'stack' && alive.every((a) => B.ready.has(a))) { B.phase = 'enter'; B.t0 = this.time; this.radio.say(alive[0].who, 'בעמדה. נכנסים!'); this.fx.puff(B.door.x, B.door.y + 1, B.door.z, 'smoke', 10, 1, 2, 2); this.audio.shot('rifle', B.door.x, B.door.y + 1, B.door.z); this.alertNoise(new THREE.Vector3(B.door.x, B.door.y, B.door.z), 50); }
    if (B.phase === 'enter' && this.time - B.t0 > 6) { B.phase = 'done'; this.radio.say(alive[alive.length - 1]?.who || alive[0].who, 'חדר נקי!'); alive.forEach((a) => { a.order = 'hold'; a.holdAt = { x: a.pos.x, z: a.pos.z }; }); this.breachOp = null; }
  }
  // -------------------------------------------------------------------------------------------- frame
  loop() {
    requestAnimationFrame(() => this.loop());
    const now = performance.now(), raw = (now - this.last) / 1000, dt = Math.min(0.05, raw); this.last = now;
    this.frame(dt); this.cpuT = performance.now() - now;
    this.adapt(raw);
  }
  // dynamic resolution: when frames get slow (phones, big fights, explosions) render fewer pixels, and go back
  // up when there is room - the game keeps moving smoothly instead of stuttering
  adapt(raw) {
    if (this.state !== 'playing' || !(raw > 0) || raw > 0.5) { this.playT = 0; return; }
    // the first seconds of a mission are slow for a one-off reason (shaders and textures still being built): judged
    // as a weak device, bloom went off and the resolution down - then back up a few seconds later: a blurred,
    // flickering picture at the start. Not judged then, nor on a frame where a shader was built
    const np = this.renderer.info.programs?.length || 0, built = np !== this._np; this._np = np;
    if ((this.playT = (this.playT || 0) + raw) < 4 || built) { if (built) this.adaptT = 0; return; }
    this.ft = this.ft ? this.ft * 0.95 + raw * 0.05 : raw;
    if ((this.adaptT = (this.adaptT || 0) + raw) < 1.5) return; this.adaptT = 0;
    let pr = this.pr; const B = this.post.bloom, floor = Math.min(this.prMax, this.touchDev ? 1.4 : 1);
    // slow because of the scripts (many people / objects), not the pixels: fewer pixels would only blur the picture
    this.cpuF = this.cpuF ? this.cpuF * 0.9 + (this.cpuT || 0) * 0.1 : this.cpuT || 0;
    const gpuBound = this.ft * 1000 > this.cpuF * 1.35 + 4;
    if (this.ft > 1 / 40) { if (B.enabled && this.quality !== 'low') { B.enabled = false; this._bloomOff = true; return; } if (!gpuBound) return; pr = Math.max(floor, pr - 0.1); }   // slow: bloom goes first, then a little resolution - never a blurry picture
    else if (this.ft < 1 / 56) { if (pr < this.prMax) pr = Math.min(this.prMax, pr + 0.1); else if (this._bloomOff) { B.enabled = true; this._bloomOff = false; return; } }
    if (Math.abs(pr - this.pr) < 0.01) return;
    this.pr = pr; this.renderer.setPixelRatio(pr); this.post.composer.setPixelRatio?.(pr); this.resize();
  }
  frame(dt) {
    this.time += dt; this.dt = dt; this.frameNo = (this.frameNo || 0) + 1;
    if (this.state === 'menu' || this.state === 'loading') this.menuFrame(dt);
    else if (this.state === 'playing' || this.state === 'result') this.playFrame(this.state === 'playing' ? dt : dt * 0.25);
    else if (this.state === 'film') this.film.frame(dt);
    else if (this.state === 'paused' || this.state === 'starting' || this.state === 'howto') { this.render(0); }
    this.touch?.update();
    this.input.endFrame();
  }
  menuFrame(dt) {
    // slow cinematic orbit around the base, the helicopter idling
    this.menuCam += dt * 0.025;
    const a = this.menuCam, cam = this.camera, cx = 20, cz = -20;
    cam.position.set(cx + Math.cos(a) * 46, 7 + Math.sin(a * 0.7) * 2, cz + Math.sin(a) * 46);
    cam.lookAt(cx, 2.5, cz); cam.fov = 55; cam.updateProjectionMatrix();
    spinHeli(this.world.heli, dt, 30);
    this.vm.root.visible = false;
    this.render(dt);
  }
  playFrame(dt) {
    const P = this.player, I = this.input;
    // zeroing for the precision rifles
    if (I.hit('PageUp')) { P.zero = Math.min(800, (P.zero || 300) + 50); this.audio.click(2200, 0.2); }
    if (I.hit('PageDown')) { P.zero = Math.max(100, (P.zero || 300) - 50); this.audio.click(2000, 0.2); }
    if (I.hit('KeyN')) this.post.U.uNV.value = this.post.U.uNV.value ? 0 : 1;
    if (I.hit('KeyK') && window.__dev) this.god = !this.god;
    P.update(dt);
    this.vehicles.update(dt);
    // which way the leader is travelling (the team's formation follows that, not where he looks)
    { const L = this.leaderPos(); if (this._lp && dt > 0) { const vx = (L.x - this._lp.x) / dt, vz = (L.z - this._lp.z) / dt, sp = Math.hypot(vx, vz);
        if (sp < 25) { const k = Math.min(1, dt * 6); this.leadVel = { x: (this.leadVel?.x || 0) * (1 - k) + vx * k, z: (this.leadVel?.z || 0) * (1 - k) + vz * k }; }
        const lv = Math.hypot(this.leadVel?.x || 0, this.leadVel?.z || 0);
        if (lv > 1.0) { const y = Math.atan2(-this.leadVel.x, -this.leadVel.z); if (this.leadHeading == null) this.leadHeading = y; else { const d = Math.atan2(Math.sin(y - this.leadHeading), Math.cos(y - this.leadHeading)); this.leadHeading += d * Math.min(1, dt * 2.5); } } }
      this._lp = { x: L.x, z: L.z }; }
    if (this.shake > 0.01) { const k = this.shake * 0.03; this.camera.rotateX((Math.random() - 0.5) * k); this.camera.rotateY((Math.random() - 0.5) * k); this.shake = Math.max(0, this.shake - dt * 1.6); }
    this.orders(); this.updateBreach();
    for (const a of this.agents) a.update(dt);
    const cp = this.camera.position; this.cullPeople();
    for (const h of this.actors) h.update(dt, h.pos.distanceTo(cp) > 70);
    // nobody's body right on the camera (a teammate behind you when the camera is over your shoulder): hide him, not a dark blob
    for (const h of this.actors) if (h.model && h.ready) { const inside = !h.dead && Math.hypot(h.pos.x - cp.x, h.pos.z - cp.z) < 0.6 && cp.y > h.pos.y - 0.2 && cp.y < h.pos.y + 2.0; if (h.model.visible === inside) { h.model.visible = !inside; if (h.gun && h.visible) h.gun.group.visible = !inside && !h.seat; } }
    this.ballistics.update(dt); this.grenades.update(dt);
    this.mission?.update(dt);
    this.medic.update(dt);
    this.doors.update(dt);
    this.vehicles.afterMission();
    this.radio.update(dt);
    this.hud.update(dt);
    this.minimap.update(dt);
    if (this.vm.ready) { this.vm.update(dt, P.vmState()); this.vm.light(this.sky, this.camera.quaternion, P.shade); }
    this.updateTpBody(dt);
    if (P.dead || P.vehicle || this.tpOn) this.vm.root.visible = false;   // no gun in your hands at the wheel (or when down, or seen from behind)
    // suppression: blur/desaturate a little while bullets snap past
    P.suppress = Math.max(0, (P.suppress || 0) - dt * 0.5);
    this.post.U.uHurt.value = Math.max(this.hud.dmg * 0.8, (1 - P.health / 100) * 0.35, P.suppress * 0.3);
    this.post.U.uFlash.value = Math.max(0, this.post.U.uFlash.value - dt * 0.6);
    { const d = new THREE.Vector3(0, 0, -1).applyQuaternion(this.camera.quaternion); this.audio.setListener(cp.x, cp.y, cp.z, Math.atan2(-d.x, -d.z)); }
    // the space you are in: rooms echo short and bright, a closed vehicle muffles the world outside
    if ((this.envT = (this.envT || 0) - dt) < 0) {
      this.envT = 0.25; const ph = this.physics; let n = 0;
      const up = ph.ray(cp.x, cp.y, cp.z, 0, 1, 0, 9) ? 1 : 0;
      for (const [x, z] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) if (ph.ray(cp.x, cp.y, cp.z, x, 0, z, 9, P.vehicle?.box)) n++;
      const V = P.vehicle, inVeh = V && this.vehicles.camMode === 'cockpit';
      this.audio.setEnv(inVeh ? 0 : up * Math.min(1, n / 3), inVeh && V.type !== 'jeep');
    }
    // heartbeat when hurt
    if (P.health < 35 && !P.dead && (this._hb = (this._hb || 0) - dt) < 0) { this._hb = 0.9; this.audio.heartbeat(1 - P.health / 35); }
    this.render(dt);
  }
  // who is on screen (see Human.cull)
  cullPeople() {
    const c = this.camera; c.updateMatrixWorld(); _pm.multiplyMatrices(c.projectionMatrix, c.matrixWorldInverse); _fr.setFromProjectionMatrix(_pm);
    for (const h of this.actors) h.cull(_fr, c.position);
  }
  render(dt) {
    this.sky.update(dt, this.camera.position);
    this.world.update(dt, this.time);
    this.fx.update(dt, heightAt, this.scene.fog);
    if (this.state === 'playing' || this.state === 'film') this.contact?.update();
    this.post.render(dt);
  }
}
const G = window.__game = new Game();
