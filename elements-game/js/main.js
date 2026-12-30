// ELEMENTS - main: boots the engine and the world, runs the title screen, the character creator and the game loop,
// and connects the systems (player, people, spells, quests, story events, interface, sound, saving).
import { banter } from './game/banter.js';
import { Cities } from './world/cities.js';
import { Ships } from './world/ships.js';
import * as THREE from 'three';
import { net } from './core/net.js';
import { createRenderer, Post } from './render/renderer.js';
import { Textures, TEX } from './render/textures.js';
import { SkySystem } from './render/sky.js';
import { Terrain } from './world/terrain.js';
import { Water } from './world/water.js';
import { Vegetation } from './world/vegetation.js';
import { Village, ELEMENT_COLORS } from './world/village.js';
import { Collision } from './world/collision.js';
import * as layout from './world/layout.js';
import { Input } from './core/input.js';
import { Audio } from './core/audio.js';
import { CameraRig } from './core/camera.js';
import { Humans, HEADS, BODIES, LITE } from './actors/humans.js';
import { Player } from './actors/player.js';
import { NPC, Companion } from './actors/npc.js';
import { Glider } from './actors/glider.js';
import { Bison } from './actors/bison.js';
import { Hollow } from './actors/hollow.js';
import { Particles } from './elements/particles.js';
import { Magic } from './elements/magic.js';
import { Progress } from './elements/progress.js';
import { AvatarState } from './elements/avatar.js';
import { Detail } from './render/detail.js';
import { dress } from './actors/attire.js';
import { Guard } from './elements/guard.js';
import { ELEMENTS, ORDER, ABILITIES } from './elements/defs.js';
import { Quests, Inventory } from './game/quests.js';
import { CAST, DIALOGUES, QUESTS, routineFor } from './game/story.js';
import { Voice, Dialogue } from './game/dialogue.js';
import { Save } from './game/save.js';
import { Chapters } from './game/chapters.js';
import { Cinema, NARRATOR } from './game/cinema.js';
import { Broadcast } from './render/broadcast.js';
import { INTRO } from './game/intro.js';
import { Saga, SAGA_DIALOGUES, SAGA_QUESTS } from './game/saga.js';
import { Sanctum } from './world/sanctum.js';
import { Regions, REGION_DIALOGUES, REGION_QUESTS } from './world/regions.js';
import { Snowfall } from './world/snowfall.js';
import { HUD, CAPE_COLORS } from './ui/hud.js';
import { setupTouch } from './ui/touch.js';
import { clamp, rand, pick, damp } from './core/util.js';

const $ = (s) => document.querySelector(s);
Object.assign(DIALOGUES, SAGA_DIALOGUES, REGION_DIALOGUES); Object.assign(QUESTS, SAGA_QUESTS, REGION_QUESTS);   // the saga's conversations and quests join the world's
// the hero: a boy of about 13-14 - shaved head with an arrow tattoo, orange shirt, yellow trousers, long brown boots, a saffron cape
const HERO = { name: 'Arin', gender: 'male', head: 'Male_Adult_09', body: 'Male_Adult_09', bodyName: 'גופייה כתומה, גלימה אדומה קצרה מאחור, מכנסיים צהובים ומגפיים חומים', height: 1.3 };
const PL = layout.PLACES;

class Game {
  constructor() {
    window.__game = this; this.layout = layout;
    this.settings = this._loadSettings();
    this.state = { phase: 'loading', hero: { ...HERO }, flags: {}, affinity: 0, day: 1 };
    this.enemies = []; this.enemyProj = []; this.npcs = []; this.npcById = {}; this.flash = 0;
    this.boot().catch((e) => { console.error(e); $('#loadText').textContent = 'שגיאה בטעינה: ' + e.message; });
  }
  _loadSettings() {
    let s = {}; try { s = JSON.parse(localStorage.getItem('elements_settings') || '{}'); } catch {}
    const touch = matchMedia('(pointer: coarse)').matches;
    return { quality: s.quality || 'medium', vol: s.vol, voice: s.voice ?? true, sens: s.sens ?? 1, invertY: !!s.invertY };
  }
  saveSettings() { try { localStorage.setItem('elements_settings', JSON.stringify(this.settings)); } catch {} }
  async step(p, text) { this._realP = Math.max(this._pacing ? (this._realP || 0) : 0, p); if (!this._pacing) this._showPct(p); if (text) $('#loadText').textContent = text; await new Promise((r) => setTimeout(r, 16)); }
  // the loading bar with a percentage under it
  _showPct(p) { $('#loadBar').style.width = p + '%'; $('#loading').style.setProperty('--p', p); let e = document.getElementById('loadPct'); if (!e) { e = document.createElement('div'); e.id = 'loadPct'; e.style.cssText = 'margin-top:12px;font:600 22px/1 system-ui,sans-serif;color:#f3ead8;letter-spacing:1px;direction:ltr'; $('#loadBar').parentElement.after(e); } e.textContent = Math.round(p) + '%'; }
  // entering the world: the percentage glides after the real progress (never standing still, never past 95 before the
  // world is ready) and the moment everything is loaded it goes to 100 and in - no waiting on a fixed timetable
  _paceLoad() {
    this._pacing = true; this._loadDone = false; this._realP = 0; this._showPct(1);
    // the number climbs one by one after the real work (with a small jump now and then when a big piece is done), never
    // stands still for long, never goes back, and only reaches 100 when everything really is ready
    return new Promise((res) => {
      let p = 1;
      const tick = () => {
        if (this._loadDone) { p = Math.min(100, p + Math.max(3, (100 - p) * 0.3)); this._showPct(Math.floor(p)); if (p >= 100) { this._pacing = false; return setTimeout(res, 200); } return setTimeout(tick, 40); }
        const goal = Math.min(99, (this._realP || 0) + 3);   // (a little ahead of the real work, never far: it must not reach the end and wait there)
        if (p < goal) p = Math.min(goal, p + Math.max(0.3, (goal - p) * 0.1));
        this._showPct(Math.floor(p)); setTimeout(tick, 80);
      };
      tick();
    });
  }
  // every shader of the world made ready a piece at a time behind the loading screen (it was all at once: the page
  // froze for many seconds and the number stood still at one percent). Where the graphics chip can build them in the
  // background, the page does not wait at all; elsewhere each piece is a short pause and the number moves between them
  async _precompile(p0, p1) {
    const R = this.renderer, kids = [...this.scene.children]; if (!kids.length || !R.compileAsync) return;
    const per = Math.max(1, Math.ceil(kids.length / 30));
    for (let i = 0; i < kids.length; i += per) {
      for (const [j, o] of kids.slice(i, i + per).entries()) { this._realP = Math.max(this._realP || 0, p0 + (p1 - p0) * Math.min(1, (i + j) / kids.length)); try { await Promise.race([R.compileAsync(o, this.camera, this.scene), new Promise((r) => setTimeout(r, 1500))]); } catch (e) { /* built when first drawn */ }
        // and its pictures sent to the graphics chip now, a few at a time (all of them in one draw was a long freeze)
        const tex = new Set(); o.traverse((m) => { for (const mt of m.material ? [m.material].flat() : []) for (const k in mt) if (mt[k]?.isTexture && mt[k].image) tex.add(mt[k]); });
        let n = 0; for (const t of tex) { try { if (R.properties.get(t).__version === t.version) continue; R.initTexture(t); } catch (e) { continue; } if (++n % 3 === 0) await new Promise((r) => setTimeout(r, 0)); } }
      this._realP = Math.max(this._realP || 0, p0 + (p1 - p0) * Math.min(1, (i + per) / kids.length));
      await new Promise((r) => setTimeout(r, 0));
    }
  }
  async boot() {
    const canvas = $('#game'), q = this.settings.quality; const paced = this._paceLoad();
    await this.step(4, 'מכין את מנוע הגרפיקה…');
    this.renderer = createRenderer(canvas, q);
    // the graphics context can be lost (a phone short of memory takes it back): keep the game, save it, and wait for the
    // context to come back; if it does not, reload — the game continues from the save instead of closing
    canvas.addEventListener('webglcontextlost', (e) => { e.preventDefault(); console.warn('graphics context lost');
      try { this.save?.write(); } catch (er) { /* */ }
      clearTimeout(this._ctxT); this._ctxT = setTimeout(() => { try { this.save?.write(); } catch (er) { /* */ } location.reload(); }, 4000); }, false);
    canvas.addEventListener('webglcontextrestored', () => { clearTimeout(this._ctxT); console.warn('graphics context restored'); }, false);
    this.scene = new THREE.Scene();
    this.camera = new THREE.PerspectiveCamera(62, innerWidth / innerHeight, 0.1, 9000);
    addEventListener('resize', () => { this.camera.aspect = innerWidth / innerHeight; this.camera.updateProjectionMatrix(); });
    this.input = new Input(canvas); this.audio = new Audio(); if (this.settings.vol) Object.assign(this.audio.vol, this.settings.vol);
    await this.step(10, 'יוצר טקסטורות…');
    TEX.aniso = Math.min(16, this.renderer.capabilities.getMaxAnisotropy?.() || 8); this.textures = new Textures(q); for (const k of ['grass', 'dirt', 'rock', 'sand']) this.textures.get(k);
    await this.step(22, 'מעצב את עמק סנוויל…');
    this.terrain = new Terrain(this.scene, this.textures, q);
    this.collision = new Collision(this.terrain);
    await this.step(36, 'שמיים, אור ומזג אוויר…');
    this.sky = new SkySystem(this);
    await this.step(44, 'אגם מירומיר ומפל הכסף…');
    this.water = new Water(this);
    await this.step(52, 'בונה את הכפר ואת מעגל הארבעה…');
    this.village = new Village(this);
    await this.step(60, 'מגדל עצים, דשא ופרחים…');
    this.vegetation = new Vegetation(this);
    this.terrain.outer.setVegetation(this.vegetation, this.collision);
    this.sanctum = new Sanctum(this);
    this.regions = new Regions(this);
    try { this.snowfall = new Snowfall(this); } catch (e) { console.warn('snowfall', e); }
    this.cities = new Cities(this);
    this.ships = new Ships(this);   // the great cities and villages of the wide world (built when you come near)   // the four peoples: Ilvaris, Corran Bay, Varo-Dun, Cinderhold
    await this.step(70, 'מערכת היסודות…');
    this.particles = new Particles(this);
    this.magic = new Magic(this);
    this.progress = new Progress(this);
    this.inv = new Inventory(this);
    this.quests = new Quests(this, QUESTS);
    // a weak or dropped connection: say so (on the loading screen, or as a short note in play) while the downloads retry
    { let lastT = 0; net.listeners.add((st) => { const L = document.getElementById('loading'), T = document.getElementById('loadText'), msg = st === 'offline' ? 'אין חיבור לאינטרנט · ממתין שהחיבור יחזור…' : st === 'retry' ? 'החיבור חלש · ממשיך לנסות…' : st === 'online' ? 'החיבור חזר · ממשיך…' : '';
      if (!msg) return; if (L?.classList.contains('show') && T) { T.textContent = msg; return; } const now = performance.now(); if (now - lastT > 8000 || st !== 'retry') { lastT = now; this.hud?.toast?.(msg, 3); } }); }
    this.voice = new Voice(this); this.voice.enabled = this.settings.voice;
    this.dialogue = new Dialogue(this);
    this.save = new Save(this);
    this.cam = new CameraRig(this); this.cam.sens = this.settings.sens; this.cam.invertY = this.settings.invertY;
    this.post = new Post(this.renderer, this.scene, this.camera, q);
    await this.step(78, 'טוען אנימציות של בני אדם…');
    this.humans = new Humans(this);
    await this.humans.init();
    await this.step(88, 'מכין את הדמויות…');
    await Promise.all([this.humans.load(this.state.hero.head), this.humans.load(this.state.hero.body)]);
    this._moonpetals(); this._marker(); this._birds(); this._scraps();
    this.hud = new HUD(this);
    this.chapters = new Chapters(this); this.cinema = new Cinema(this); this.broadcast = new Broadcast(this); this.saga = new Saga(this);
    setupTouch(this);
    await this.step(96, 'מחמם את המעיינות…');
    // warm up shaders
    this.cam.setOrbit(new THREE.Vector3(PL.lake.x - 40, 8, PL.lake.z - 10), 80, 30);
    this.sky.time = 17.6; this.sky.update(0.016, this.camera.position); this.water.update(0.016);
    await this._precompile(96, 99);
    this.renderer.compile(this.scene, this.camera);
    this._loadDone = true; await paced;
    $('#loading').classList.remove('show');
    try { sessionStorage.removeItem('bootTry'); } catch (e) { /* */ }
    this._title();
    this.last = performance.now();
    this.renderer.setAnimationLoop(() => this.frame());
    this._keys();
  }
  // ---------------- title & creator ----------------
  _title() {
    this.state.phase = 'title'; $('#title').classList.add('show');
    // the Windmere Sanctum adrift on its clouds against the setting sun; the island stands clear of the menu
    { const S = PL.sanctum, a = 0.95, wide = innerWidth > innerHeight, off = wide ? 44 : 0; this.cam.setOrbit(new THREE.Vector3(S.x, wide ? 66 : 56, S.z), wide ? 225 : 300, wide ? 34 : 44); Object.assign(this.cam.orbit, { a, home: a, sway: 0.07, look: new THREE.Vector3(S.x + Math.cos(a) * off, wide ? 62 : 56, S.z - Math.sin(a) * off) }); const O = this.cam.orbit; this.cam.pos.set(O.center.x + Math.sin(a) * O.r, O.center.y + O.h, O.center.z + Math.cos(a) * O.r); this.cam.look.copy(O.look); this.cam.fov = 40; }
    $('#btnContinue').disabled = !this.save.exists();
    $('#btnContinue').onclick = () => { this.audio.start(); this.continueGame(); };
    // one fixed hero (Arin, the Keeper's foundling): New Game goes straight into the world
    $('#btnNew').onclick = () => { this.audio.start(); this.audio.play('uiOpen'); this.newGame('air'); };
    $('#btnSettings').onclick = () => { this.audio.start(); this.openMenu('settings'); };
    $('#btnCredits').onclick = () => $('#credits').classList.add('show');
  }
  async _creator() {
    $('#title').classList.remove('show'); $('#creator').classList.add('show'); this.state.phase = 'creator';
    const H = this.state.hero, C = PL.circle, spot = new THREE.Vector3(C.x + 2, C.h + 0.8, C.z + 3);
    this.sky.time = 17.2; this.sky.envTimer = 0; this.sky.setWeather('clear'); this.sky.cur.cover = 0.25; this.sky.weatherTimer = 9999;
    this.cam.setOrbit(spot.clone().setY(spot.y + 1.0), 3.4, 0.25); this.cam.orbit.a = 0.4;
    this.input.dragLook = false;
    const cv = $('#game'); let drag = false;
    cv.onpointerdown = () => { drag = true; this.input.dragLook = true; }; addEventListener('pointerup', () => { drag = false; this.input.dragLook = false; });
    let hi = 0, bi = 0, el = 'air';   // everyone starts with air (another element can still be chosen)
    const rebuild = async () => {
      const heads = HEADS[H.gender], bodies = BODIES[H.gender];
      H.head = heads[hi % heads.length]; H.body = bodies[bi % bodies.length][0]; H.bodyName = bodies[bi % bodies.length][1];
      $('#crHead').textContent = `${(hi % heads.length) + 1} / ${heads.length}`; $('#crBody').textContent = H.bodyName;
      const token = (this._crTok = (this._crTok || 0) + 1);
      const ch = await this.humans.make(H.head, H.body, { cape: H.cape, height: H.height });
      if (token !== this._crTok) return;
      if (this.preview) this.preview.removeFrom(this.scene);
      this.preview = ch; ch.addTo(this.scene); ch.root.position.copy(spot); ch.root.rotation.y = 0.2; ch.footIK = false;
    };
    $('#crGender').querySelectorAll('button').forEach((b) => b.onclick = () => { $('#crGender').querySelectorAll('button').forEach((x) => x.classList.toggle('on', x === b)); H.gender = b.dataset.v; hi = bi = 0; H.height = H.gender === 'male' ? 1.78 : 1.68; $('#crHeight').value = Math.round(H.height * 100); $('#crHeightV').textContent = $('#crHeight').value + ' ס״מ'; if (!$('#crName').dataset.touched) $('#crName').value = H.gender === 'male' ? 'Arin' : 'Lyra'; rebuild(); this.audio.play('ui'); });
    document.querySelectorAll('#creator .arr').forEach((b) => b.onclick = () => { const d = +b.dataset.d; if (b.dataset.k === 'head') hi = (hi + d + 100) % HEADS[H.gender].length; else bi = (bi + d + 100) % BODIES[H.gender].length; rebuild(); this.audio.play('ui'); });
    $('#crName').oninput = () => { $('#crName').dataset.touched = 1; };
    $('#crHeight').oninput = () => { H.height = $('#crHeight').value / 100; $('#crHeightV').textContent = $('#crHeight').value + ' ס״מ'; clearTimeout(this._hT); this._hT = setTimeout(rebuild, 250); };
    const sw = $('#crCape'); sw.innerHTML = '';
    for (const c of CAPE_COLORS) { const b = document.createElement('button'); b.style.background = '#' + c.toString(16).padStart(6, '0'); if (c === H.cape) b.className = 'on'; b.onclick = () => { H.cape = c; sw.querySelectorAll('button').forEach((x) => x.classList.toggle('on', x === b)); this.preview?.cape?.setColor(c); this.audio.play('ui'); }; sw.appendChild(b); }
    const ce = $('#crEl'); ce.innerHTML = '';
    for (const e of ['air', ...ORDER.filter((x) => x !== 'air')]) { const E = ELEMENTS[e], b = document.createElement('button'); b.style.setProperty('--c', E.color); b.innerHTML = `<span class="g">${E.glyph}</span>${E.he}`; b.onclick = () => { el = e; ce.querySelectorAll('button').forEach((x) => x.classList.toggle('on', x === b)); $('#crElDesc').innerHTML = `<b style="color:${E.color}">${E.he} · ${E.en}</b><br>${E.style}<br>יתרון: ${E.perk}`; this._previewElement(e); this.audio.play('ui'); }; ce.appendChild(b); if (e === el) b.click(); }
    $('#crStart').onclick = () => { H.name = ($('#crName').value || 'Arin').trim().slice(0, 16); cv.onpointerdown = null; this.newGame(el); };
    $('#crBack').onclick = () => { $('#creator').classList.remove('show'); if (this.preview) { this.preview.removeFrom(this.scene); this.preview = null; } this._title(); };
    await rebuild();
  }
  _previewElement(e) {
    if (!this.preview) return; const ch = this.preview, caster = { pos: ch.root.position, yaw: ch.root.rotation.y, char: ch, team: 'preview', power: 1, cds: {}, aim: () => { const f = new THREE.Vector3(Math.sin(ch.root.rotation.y), 0, Math.cos(ch.root.rotation.y)); const from = ch.root.position.clone().setY(ch.root.position.y + 1.3); return { from, dir: f, point: from.clone().addScaledVector(f, 12), target: null }; } };
    const id = { water: 'water_shield', fire: 'heat_shield', earth: 'stone_armor', air: 'wind_shield' }[e];
    this.magic.cast(caster, id);
  }
  // ---------------- starting / continuing ----------------
  async newGame(el) {
    if (this._starting) return; this._starting = true;   // a second tap must not load the world twice
    this.save.clear();
    this.progress.reset('air'); this.state.flags = {}; this.state.affinity = 0;
    this.chapters.start();   // the saga: chapters, starting with the Prologue a hundred years ago
    $('#creator').classList.remove('show'); $('#title').classList.remove('show');
    this.cinema.black();
    await this._enterWorld(true);
    await this.saga.startPrologue();
    this.save.write();
  }
  async continueGame() {
    if (this._starting) return;   // a second tap on Continue must not load the world (and everyone in it) twice
    const S = this.save.read(); if (!S) return this._creator();
    this._starting = true;
    $('#title').classList.remove('show');
    Object.assign(this.state, S.state); this.state.phase = 'loading';
    this.progress.fromJSON(S.progress); this.inv.items = S.inv || {};
    const { paced } = await this._enterWorld(false, true);
    this._holdScenes = true;
    this.quests.fromJSON(S.quests, false);
    // saves from before the journey: the old chapter-two quest becomes the teachers' path
    if (this.quests.started('main2') && !this.quests.started('path_water')) { this.quests.state.main2.done = true; this.quests.start('path_water'); }
    if (S.avatarCool != null) this.avatar.cool = Math.min(20, S.avatarCool);
    this.player.place(S.pos[0], S.pos[2], S.pos[3]); this.player.pos.y = Math.max(this.player.pos.y, S.pos[1]); this.player.hp = S.hp || 100;
    this.cam.yaw = S.pos[3] + Math.PI;
    this.sky.time = S.time ?? 9; this.sky.setWeather(S.weather || 'clear'); this.sky.envTimer = 0;
    for (const [k, lit] of Object.entries(S.monoliths || {})) if (lit) this.lightMonolith(k, true);
    if (S.heart) this._heartGlow();
    if (this.chapters.on) this.saga.onLoad(S);
    else if (this.state.flags.rheaMet) { if (S.companion?.inParty) { this.companion.join(); this.companion.teleportNear(); } }
    this.bison?.fromJSON(S.bison);
    // now that the story has set the scene, each active quest puts its own step back (people in place, the hour, ...)
    this.quests.runLoadHooks();
    this.bringIvo(S.ivo || 'village');
    for (const f of this.petals) if (this.state.flags['petal' + f.i]) { f.taken = true; this.scene.remove(f.g); }
    this.hud.questUpdate(); this.hud.elementChanged();
    // everything is in place: make every shader of what is now on stage ready, so the first steps do not stutter -
    // still behind the loading screen (it used to happen after it was gone: the game froze just as it began)
    await this.step(93, 'כמעט מוכן…'); await this._warmAll(93, 99);
    this._loadDone = true; await paced; this._holdScenes = false; this._revealWorld();
    this.hud.banner('ברוכים השבים', `${this.state.hero.name} · ${ELEMENTS[this.progress.active].en}`, 3);
  }
  // a new game: a narrator explains the world, the hero and the Avatar State over the loading screen (English voice, Hebrew subtitles)
  async _playIntro() {
    let sub = document.getElementById('loadSub');
    if (!sub) { sub = document.createElement('div'); sub.id = 'loadSub'; sub.style.cssText = 'margin:22px auto 0;max-width:min(680px,88vw);min-height:3.2em;font:500 19px/1.5 system-ui,sans-serif;color:#fff;text-align:center;direction:rtl;text-shadow:0 1px 3px #000;transition:opacity .35s'; ($('#loadPct') || $('#loadBar').parentElement).after(sub); }
    this._introSkip = false;
    for (const L of INTRO) {
      if (this._introSkip || !$('#loading').classList.contains('show')) break;
      sub.style.opacity = 0; await new Promise((r) => setTimeout(r, 250)); if (this._introSkip) break; sub.textContent = L.he; sub.style.opacity = 1;
      await this.voice.speak(NARRATOR, L.en); await new Promise((r) => setTimeout(r, 400));
    }
    sub.style.opacity = 0;
  }
  // the world is ready while the narrator is still talking: a button lets the player in at once (or they listen to the end)
  _startButton(told) {
    const b = document.createElement('button'); b.id = 'btnEnter'; b.className = 'mbtn primary'; b.textContent = 'המשחק מוכן · התחל לשחק'; b.style.cssText = 'margin-top:18px;min-width:220px;font-weight:700;touch-action:manipulation';
    $('#loading').appendChild(b); $('#loadText').textContent = '';
    return Promise.race([told, new Promise((r) => { b.onclick = r; })]).then(() => { this._introSkip = true; this.voice.stop(); b.remove(); const s = document.getElementById('loadSub'); if (s) s.textContent = ''; });
  }
  // hold: the loading screen stays up (a saved game still has its own setting-up to do behind it - see continueGame)
  async _enterWorld(intro = false, hold = false) {
    $('#loading').classList.add('show'); const paced = this._paceLoad(); const told = intro ? this._playIntro().catch(() => {}) : null; await this.step(30, 'מכין את הגיבור/ה…');
    const H = this.state.hero = { ...HERO, name: this.state.hero?.name || HERO.name };   // the one fixed hero
    if (this.preview) { this.preview.removeFrom(this.scene); this.preview = null; }
    const ch = await this.humans.make(H.head, H.body, { height: H.height, footIK: true });
    ch.addTo(this.scene); ch.youthful(1.27); ch.makeBald(); ch.recolorOutfit({ shirt: 0xf5921f, pants: 0x8a6a4a, boots: 0x7a2a18, sleeveless: true }); dress(ch, null, null, { acc: ['drape', 'sashTails'], drape: 0xd8681a, sash: 0x8a2e18 }); ch.broaden(1.1); for (const e of [ch.bones.eyeL, ch.bones.eyeR]) e?.scale.setScalar(1.26);   // a boy of twelve: small, slim, a child's larger head and eyes   // eyes at a natural size (not bulging)   // orange sleeveless top, no cape
    if (this.player?.glider) this.scene.remove(this.player.glider.root);
    this.player = new Player(this, ch);
    this.player.glider = new Glider(this, this.player);   // folded on the hero's back
    this.avatar ||= new AvatarState(this);
    this.guard ||= new Guard(this);
    this.bison ||= new Bison(this);   // the sky bison: away until you call it
    // story lights exist from the start, switched off (phones skip them: every light costs every pixel)
    if (!this._fixedLights) { this._fixedLights = {}; if (!matchMedia('(pointer: coarse)').matches) { for (const e of ['water', 'fire', 'earth', 'air']) { const l = new THREE.PointLight(0xffffff, 0, 14, 2); this.scene.add(l); this._fixedLights['mono_' + e] = l; } const h = new THREE.PointLight(0xffd27a, 0, 16, 2); this.scene.add(h); this._fixedLights.heart = h; } }
    await this.step(32, 'מכין את העולם…'); await this._precompile(32, 52);
    await this._warmup();
    await this.step(56, 'אנשי לומנריץ׳ מתעוררים…');
    await this._spawnCast();
    await this.step(72, 'מכין את האור והצבעים…'); await this._precompile(72, 92);
    if (!hold) await this._warmAll(92, 95);   // (a saved game does this once its own state is in place)
    await this.step(hold ? 92 : 96, 'כמעט מוכן…');
    if (hold) { this.state.phase = 'playing'; return { paced }; }
    this._loadDone = true; await paced; if (told) await this._startButton(told);
    this._revealWorld();
  }
  _revealWorld() {
    $('#loading').classList.remove('show'); this.hud.show(true); document.body.classList.add('playing');
    this.state.phase = 'playing'; this.input.wantLock = true; this.input.requestLock(); setTimeout(() => this.voice._warm?.(), 25000);   // (the voices of the rest of the story, quietly in the background)
    this.cam.mode = 'follow'; this.cam.orbit = null; this.sky.weatherTimer = rand(200, 400);
    this.hud.elementChanged(); this.hud.questUpdate();
  }
  async _spawnCast() {
    const R = routineFor(this), V = PL.village;
    // the main characters first, villagers afterwards (in the background)
    const make = async (o) => {
      const ch = await this.humans.make(o.head, o.body, { cape: o.cape, capeLen: o.capeLen, height: o.height || (o.head.includes('Female') ? rand(1.6, 1.72) : rand(1.72, 1.88)) });
      ch.addTo(this.scene);
      const npc = o.companion ? new Companion(this, ch, o) : new NPC(this, ch, { ...o, routine: o.villager ? R : [], home: o.villager ? this.village.houses[this.npcs.length % this.village.houses.length].door : null });
      this.npcs.push(npc); this.npcById[o.id] = npc; if (o.companion) this.companion = npc;
      if (this._pacing) this._realP = Math.min(71, (this._realP || 0) + 1);   // (the number moves with every person)
      return npc;
    };
    for (const o of CAST.filter((c) => !c.villager)) await make(o);
    // everyone is loaded before play starts (loading them during play caused stalls)
    // phones: the villagers with daily routines are left out (six more people filled an iPhone's memory and it closed the game)
    if (!LITE) for (const o of CAST.filter((c) => c.villager)) { try { await make(o); } catch (e) { console.warn('villager', e); } }
    if (this.chapters?.on) await this.saga.spawn();   // the saga's people (monks of the Sanctum, Tam)
  }
  // ---------------- systems API used by the modules ----------------
  hittables(team) {
    if (team === 'enemy') return [this.player, this.companion?.inParty ? this.companion : null, this.companion2?.inParty ? this.companion2 : null].filter(Boolean);
    const L = this.enemies.filter((e) => e.alive);
    if (team === 'player') { for (const t of this.village.targets) { t.hit ||= (d, el, dir, k, src) => this._targetHit(t, el, dir, src); t.radius = 0.75; L.push(t); } L.push(...this._monolithTargets()); if (this.sanctum?.state === 'intact') L.push(...this.sanctum.targets); L.push(...(this.regions?.targets() || []), ...(this.saga?.targets?.() || [])); for (const n of this.npcs) if (n !== this.companion && n !== this.companion2 && !n.hidden && n.pos.distanceTo(this.player.pos) < 40) L.push(n); }
    return L;
  }
  _monolithTargets() {
    return this._monoT ||= Object.values(this.village.monoliths).map((m) => ({ pos: m.pos.clone().setY(m.pos.y - 2.5), center: m.pos.clone().setY(m.pos.y - 2.5), radius: 1.6, isMonolith: true, hit: (d, el, dir, k, src) => { if (src?.isPlayer && !m.lit && this.progress.el[el]?.learned && el === m.el) { this.lightMonolith(m.el); this.quests.event('light', { el }); } } }));
  }
  _targetHit(t, el, dir, src) {
    t.wobV += 9 * (Math.random() < 0.5 ? 1 : -1); t.ringMat.emissive?.setHex?.(0xff5020);
    if (!src?.isPlayer) return;
    t.hits++; this.audio.play('hit', t.pos);
    this.quests.event('hits', { el });
    this.progress.addXP(this.progress.active, 3);
    if (this.trialOn) { this.trialHits.add(t); const s = this.quests.state.bram_trial; if (s) { s.n = this.trialHits.size; if (s.n >= 8) this.quests.advance('bram_trial'); } }
  }
  enemyBolt(from, dir, dmg, owner) {
    const self = this, core = new THREE.Mesh(this.magic.sphere, new THREE.MeshBasicMaterial({ color: new THREE.Color(2.2, 0.8, 3.5) })); core.scale.setScalar(0.22); this.scene.add(core);
    const b = { pos: from.clone(), vel: dir.clone().multiplyScalar(15), t: 0, mesh: core, alive: true };
    this.enemyProj.push(b);
    b.update = (dt) => {
      b.t += dt; b.pos.addScaledVector(b.vel, dt); core.position.copy(b.pos);
      this.particles.emit({ pos: b.pos, count: 2, spread: 0.08, life: [0.2, 0.4], size: [0.35, 0.05], color: 0xb070ff, intensity: 2.5, alpha: [1, 0], sprite: 'glow', add: true, exact: true });
      let hit = null; for (const t of this.hittables('enemy')) if (t.center.distanceTo(b.pos) < 0.7) hit = t;
      if (hit || b.t > 3 || b.pos.y < this.terrain.heightAt(b.pos.x, b.pos.z) || this.magic._solidAt(b.pos, null)) {
        if (hit) hit.hurt(dmg, 'shadow', b.vel.clone().setY(0).normalize());
        this.particles.emit({ pos: b.pos, count: 16, spread: 0.2, radial: 3, life: [0.3, 0.6], size: [0.4, 0.05], color: 0xb070ff, intensity: 2, alpha: [1, 0], sprite: 'glow', add: true, drag: 3 });
        b.alive = false;
      }
      if (!b.alive) this.scene.remove(core);
      return b.alive;
    };
  }
  enemyProjectilesNear(p, r, destroy) { for (const b of this.enemyProj) if (b.alive && b.pos.distanceTo(p) < r) { if (destroy) { b.alive = false; this.scene.remove(b.mesh); this.particles.emit({ pos: b.pos, count: 10, spread: 0.2, radial: 2, life: [0.3, 0.5], size: [0.3, 0.05], color: 0xffffff, alpha: [0.8, 0], sprite: 'streak', exact: true }); } } }
  spawnHollows(center, n, tag, stalkers = 0) {
    for (let i = 0; i < n + stalkers; i++) {
      const a = (i / (n + stalkers)) * Math.PI * 2, p = new THREE.Vector3(center.x + Math.cos(a) * rand(4, 9), 0, center.z + Math.sin(a) * rand(4, 9));
      const h = new Hollow(this, i < stalkers ? 'stalker' : 'wisp', p); h.tag = tag; this.enemies.push(h);
      this.particles.emit({ pos: p.clone().setY(this.terrain.heightAt(p.x, p.z) + 1.5), count: 30, spread: 0.5, radial: 2, life: [0.6, 1.2], size: [1, 2.5], color: 0x1a1024, alpha: [0.8, 0], sprite: 'smoke', drag: 2 });
    }
    this.audio.play('enemy', center);
  }
  spawnShrineHollows() { if (this.enemies.some((e) => e.tag === 'shrine' && e.alive)) return; const s = this.quests.state.main1; const left = 4 - (s?.n || 0); if (left <= 0) return; this.spawnHollows(new THREE.Vector3(PL.shrine.x, 0, PL.shrine.z), Math.max(0, left - 1), 'shrine', left >= 1 ? 1 : 0); this.hud.toast('⚠ חלולים מגיחים מהצללים!'); }
  onEnemyKilled(e) { this.quests.event('kill', { tag: e.tag }); this.player.combatT = 0; }
  healAround(c, r, n) { for (const t of [this.player, this.companion]) if (t && t.pos.distanceTo(c.pos) < r) { t.hp = Math.min(t.maxHp, t.hp + n); } this.hud.toast(`✚ ריפוי +${n}`); }
  flag(k, v) { if (v === undefined) return this.state.flags[k]; this.state.flags[k] = v; }
  affinity(n) { this.state.affinity = (this.state.affinity || 0) + n; }
  reflectionHide() { const L = [this.vegetation.grass, ...this.particles.points, this.sky.rainPts]; const out = []; for (const o of L) if (o.visible) { o.visible = false; out.push(o); } return out; }
  lookAtForPlayer() { let best = null, bd = 4; for (const n of this.npcs) { if (n.hidden || n.downed) continue; const d = n.pos.distanceTo(this.player.pos); if (d < bd) { bd = d; best = n; } } return best ? best.char.headPos : null; }
  setFP(on) { this.cam.setFP(on); this.player.char.visible = !on; }
  // ---------------- story events ----------------
  talkTo(id, dlg, after) {
    const npc = this.npcById[id]; if (!npc) return;
    // everyone the conversation gives a line to takes part (and only they stop what they are doing)
    const T = typeof dlg === 'string' ? DIALOGUES[dlg] : dlg; if (!T) return; const actors = { [id]: npc }; for (const n of Object.values(T.nodes)) if (n.who && n.who !== 'hero' && this.npcById[n.who]) actors[n.who] = this.npcById[n.who];
    const go = () => this.dialogue.run({ ...T, onEnd: () => after?.() }, actors);
    if (this.dialogue.active) { const w = setInterval(() => { if (!this.dialogue.active) { clearInterval(w); go(); } }, 300); } else go();
  }
  bringIvo(where) {
    const ivo = this.npcById.ivo; if (!ivo) return; this.ivoAt = where;
    const p = where === 'circle' ? this.village.spots.circleMentor : new THREE.Vector3(PL.village.x - 4, 0, PL.village.z - 19.5);
    ivo.pos.set(p.x, this.collision.groundAt(p.x, p.z, 1e9), p.z); ivo.o.yaw = where === 'circle' ? Math.atan2(this.player.pos.x - p.x, this.player.pos.z - p.z) : 0; ivo.faceYaw = ivo.yaw = ivo.o.yaw; ivo.char.cape?.reset();
  }
  lightMonolith(el, silent = false) {
    const m = this.village.monoliths[el]; if (m.lit) return; m.lit = true; m.runeMat.emissiveIntensity = 3;
    if (!silent) { this.audio.play('level', m.pos); this.magic.shake(0.3, m.pos); this.hud.banner(`המונולית של ה${ELEMENTS[el].he} התעורר`, `The ${ELEMENTS[el].en} monolith awakens`); }
    // the light was created at the start (dark): adding a light mid-game would rebuild every shader in the world (a long freeze)
    const l = this._fixedLights?.['mono_' + el]; if (l) { l.color.set(ELEMENT_COLORS[el]); l.intensity = 6; l.position.copy(m.pos).setY(m.pos.y + 0.6); }
    m.effect = () => {
      const P = this.particles, p = m.pos.clone().setY(m.pos.y - 0.2);
      if (el === 'fire') P.emit({ pos: p, count: 3, radius: 0.5, spread: 0.1, vel: new THREE.Vector3(0, 2.2, 0), life: [0.4, 0.8], size: [0.9, 0.2], color: 0xffd080, color1: 0xc0300a, intensity: 3, alpha: [1, 0], sprite: 'flame', add: true, gravity: -2, exact: true });
      else if (el === 'water') P.emit({ pos: p.clone().setY(p.y + 0.8), count: 2, radius: 0.6, spread: 0.1, life: [0.8, 1.4], size: [0.1, 0.04], color: 0xcfeaff, alpha: [0.9, 0], sprite: 'drop', swirl: 4, swirlC: p, vel: new THREE.Vector3(0, 0.6, 0), exact: true });
      else if (el === 'earth') P.emit({ pos: p.clone().setY(p.y + 0.6), count: 1, radius: 0.7, life: [1.2, 2], size: [0.12, 0.12], color: 0x8a7a62, alpha: [1, 1], sprite: 'chip', swirl: 2.5, swirlC: p, vel: new THREE.Vector3(0, 0.4, 0), exact: true });
      else P.emit({ pos: p.clone().setY(p.y + 0.4), count: 2, radius: 0.8, life: [0.6, 1.1], size: [0.08, 0.6], color: 0xffffff, alpha: [0.5, 0], sprite: 'streak', swirl: 8, swirlC: p, vel: new THREE.Vector3(0, 1.5, 0), exact: true });
    };
    if (el === 'water') { const orb = new THREE.Mesh(new THREE.SphereGeometry(0.5, 32, 24), this.magic.mat.water); orb.position.copy(m.pos).setY(m.pos.y + 0.5); this.scene.add(orb); m.orb = orb; }
  }
  ritual() {
    const e = this.progress.start, P = this.progress, E = P.el[e];
    if (E.lvl < 2) P.addXP(e, Math.max(0, 1 + (60 * Math.pow(1, 1.55)) - E.xp));
    const second = Object.entries(ABILITIES).find(([id, A]) => A.el === e && A.lvl === 2 && A.kind !== 'passive');
    if (second && !P.has(second[0])) { if (E.points < 1) E.points = 1; P.learn(second[0]); }
    if (e === 'air' && !P.has('glide')) P.known.glide = 1;
    this.hud.elementChanged();
    setTimeout(() => this.hud.banner('למדת יכולת חדשה', second ? `${second[1].he} · ${second[1].en} — מוכנה בחריץ Q` : ''), 1200);
  }
  heartVision() {
    this.flash = 1.2; this.audio.play('lightning'); this.audio.play('level');
    this.dialogue.run({ ...DIALOGUES.vision, onEnd: () => { this._heartGlow(); this.save.auto(); } }, { rhea: this.companion });   // the other elements are learned from their teachers
  }
  _chooseElement() {
    const box = $('#choose'), els = $('#chooseEls'); els.innerHTML = ''; box.classList.add('show'); this.uiBlocking = true; this.input.releaseLock();
    for (const e of ORDER.filter((x) => !this.progress.el[x].learned)) {
      const E = ELEMENTS[e], b = document.createElement('button'); b.style.setProperty('--c', E.color);
      b.innerHTML = `<span class="g">${E.glyph}</span>${E.he}<span class="d">${E.style}</span>`;
      b.onclick = () => { box.classList.remove('show'); this.uiBlocking = false; this.progress.learnElement(e); this.flag('second', e); this._heartGlow(); this.hud.elementChanged(); this.input.requestLock(); this.hud.toast('החלף/י יסוד עם 1-4 או Tab'); this.save.auto(); };
      els.appendChild(b);
    }
  }
  _heartGlow() { this.state.flags.heartLit = 1; const m = this.village.heartMat; m.emissive.setHex(0xffd27a); m.emissiveIntensity = 2.5; m.color.setHex(0xfff2d0); if (!this._heartL && this._fixedLights?.heart) { this._heartL = this._fixedLights.heart; this._heartL.intensity = 8; this._heartL.position.copy(this.village.heart.position); } }
  // the journey: a teacher awakens an element in you, and when the training is done gives you its stronger spells
  learnFrom(e) { const P = this.progress; P.learnElement(e); P.setActive(e); this.player.combo = 0; this.hud.elementChanged(); this.magic.modeFlourish?.(this.player, e, 'combat'); this.flash = Math.max(this.flash, 0.3); }
  masterGift(e, lvl) {
    const P = this.progress, E = P.el[e]; if (!E.learned) P.learnElement(e);
    const before = new Set(Object.keys(P.known)); while (E.lvl < lvl) { E.lvl++; E.points++; }
    const fresh = P._grantFree(e).filter((id) => !before.has(id) && ABILITIES[id].kind !== 'passive');
    this.hud.banner(`${ELEMENTS[e].glyph} ${ELEMENTS[e].he} — רמה ${E.lvl}`, fresh.length ? `כשפים חדשים: ${fresh.map((id) => ABILITIES[id].he).join(', ')}` : 'הכוח שלך גדל', 4);
    this.audio.play('level'); this.hud.spellsChanged?.(); this.save.auto();
  }
  startTrial() { delete this.quests.state.bram_trial; this.trialOn = true; this.trialHits = new Set(); this.quests.start('bram_trial'); }
  // talking to someone: which conversation depends on the story
  _talk(npc) {
    const Q = this.quests, id = npc.id;
    // a teacher (or anyone) the journey sends you to
    for (const qid of Q.active) { const st = Q.stageOf(qid); if (st?.type === 'talk' && st.npc === id && st.dlg) return this.talkTo(id, st.dlg, () => Q.advance(qid)); }
    if (this.regions?.talk(npc)) return;
    if (this.saga?.on && this.saga.talk(npc)) return;
    if (id === 'ivo') {
      if (Q.is('main1', 0)) return this.talkTo('ivo', 'ivo_intro', () => Q.advance('main1'));
      if (Q.is('main1', 7)) return this.talkTo('ivo', 'ivo_return', () => Q.advance('main1'));
      return npc.say(pick([["Trust the amulet, {name}.", 'סמוך/סמכי על הקמע, {name}.'], ['The Wellsprings will not wait forever.', 'המעיינות לא יחכו לנצח.'], ['Train well. The Circle teaches those who listen.', 'התאמן/י היטב. המעגל מלמד את מי שמקשיב.']]), true);
    }
    if (id === 'rhea') { if (!this.flag('rheaMet')) return npc.say(["You must be the one the Keeper sent. Come to the plaza!", 'את/ה בטח זה/זו שהשומר שלח. בוא/י לרחבה!'], true); return this.talkTo('rhea', 'rhea_chat'); }
    if (id === 'mira') { if (Q.is('mira_herbs', 1)) return this.talkTo('mira', 'mira_done', () => Q.advance('mira_herbs')); if (!Q.started('mira_herbs')) return this.talkTo('mira', 'mira_offer'); return this.talkTo('mira', 'mira_idle'); }
    if (id === 'bram') return this.talkTo('bram', Q.done('bram_trial') || Q.started('bram_trial') ? 'bram_idle' : 'bram_offer');
    if (id === 'tobin') return this.talkTo('tobin', 'tobin_talk');
    npc.say(pick(npc.o.greet || [['Hello.', 'שלום.']]), true);
  }
  // ---------------- world bits ----------------
  _moonpetals() {
    const G = PL.grove, r = mulberry(7); this.petals = [];
    const stemM = new THREE.MeshStandardMaterial({ color: 0x3a6a2a, roughness: 0.8 }), petM = new THREE.MeshStandardMaterial({ color: 0xe8f0ff, emissive: 0x9fb8ff, emissiveIntensity: 0.6, roughness: 0.4, side: THREE.DoubleSide });
    for (let i = 0; i < 9; i++) {
      const a = r() * Math.PI * 2, d = 8 + r() * 30, x = G.x + Math.cos(a) * d, z = G.z + Math.sin(a) * d, y = this.terrain.heightAt(x, z);
      const g = new THREE.Group(); const stem = new THREE.Mesh(new THREE.CylinderGeometry(0.015, 0.02, 0.5, 5), stemM); stem.position.y = 0.25; g.add(stem);
      for (let k = 0; k < 6; k++) { const p = new THREE.Mesh(new THREE.SphereGeometry(0.09, 8, 5), petM); p.scale.set(1, 0.25, 0.5); const pa = (k / 6) * Math.PI * 2; p.position.set(Math.cos(pa) * 0.08, 0.52, Math.sin(pa) * 0.08); p.rotation.y = -pa; p.rotation.z = 0.4; g.add(p); }
      g.position.set(x, y, z); this.scene.add(g); this.petals.push({ g, pos: new THREE.Vector3(x, y + 0.5, z), taken: false, i });
    }
  }
  // scrap metal lying around the valley (old blades, ingots, armour plates): Magnetic Pull draws them in as blades
  _scraps() {
    this.scraps = []; const r = mulberry(19), M = this.magic.mat;
    const spots = [[PL.shrine.x, PL.shrine.z, 14, 5], [PL.circle.x, PL.circle.z, 26, 4], [PL.dock.x, PL.dock.z, 9, 2], [PL.village.x + 22, PL.village.z - 18, 4, 2]];
    for (const [cx, cz, rad, n] of spots) for (let i = 0; i < n; i++) {
      const a = r() * Math.PI * 2, d = rad * (0.6 + r() * 0.4), x = cx + Math.cos(a) * d, z = cz + Math.sin(a) * d;
      const kind = (r() * 3) | 0, geo = kind === 0 ? new THREE.BoxGeometry(0.4, 0.1, 0.16) : kind === 1 ? this.magic.bladeGeo : new THREE.CylinderGeometry(0.22, 0.25, 0.06, 10, 1, false, 0, 4);
      const m = new THREE.Mesh(geo, r() < 0.5 ? M.metalDark : M.metal); m.position.set(x, this.collision.groundAt(x, z, 1e9) + 0.05, z); m.rotation.set(kind === 1 ? Math.PI / 2 : 0.1, r() * 6, 0); m.castShadow = true; this.scene.add(m);
      this.scraps.push({ m, home: m.position.clone(), rot: m.rotation.clone(), taken: false, t: 0 });
    }
  }
  _scrapRespawn(dt) { for (const s of this.scraps || []) if (s.taken) { s.t += dt; if (s.t > 90) { s.taken = false; s.t = 0; s.m.position.copy(s.home); s.m.rotation.copy(s.rot); this.scene.add(s.m); } } }
  _marker() {
    const m = new THREE.Mesh(new THREE.OctahedronGeometry(0.35, 0), new THREE.MeshBasicMaterial({ color: new THREE.Color(2.4, 1.9, 0.9), transparent: true, opacity: 0.85, depthTest: false }));
    m.scale.set(0.8, 1.4, 0.8); m.renderOrder = 20; this.scene.add(m); this.markerMesh = m;
  }
  _birds() {
    const geo = new THREE.BufferGeometry(); geo.setAttribute('position', new THREE.Float32BufferAttribute([0, 0, 0.25, -0.6, 0, -0.1, 0, 0, -0.15, 0, 0, 0.25, 0.6, 0, -0.1, 0, 0, -0.15], 3)); geo.computeVertexNormals();
    const mat = new THREE.MeshBasicMaterial({ color: 0x1a1a1e, side: THREE.DoubleSide }); this.birds = [];
    for (let i = 0; i < 14; i++) { const b = new THREE.Mesh(geo.clone(), mat); b.scale.setScalar(rand(0.8, 1.2)); this.scene.add(b); this.birds.push({ m: b, a: rand(0, 6.28), r: rand(30, 70), h: rand(35, 60), s: rand(0.15, 0.25), ph: rand(0, 6) }); }
  }
  _ambient(dt) {
    const sky = this.sky, p = this.player?.pos || this.camera.position;
    // birds circle over the lake by day
    for (const b of this.birds) {
      b.a += b.s * dt; b.ph += dt * 9; const x = PL.lake.x + Math.cos(b.a) * b.r, z = PL.lake.z + Math.sin(b.a) * b.r;
      b.m.position.set(x, b.h + Math.sin(b.a * 3) * 3, z); b.m.rotation.set(0, -b.a, 0); b.m.visible = sky.dayFactor > 0.3 && sky.cur.rain < 0.5;
      const pos = b.m.geometry.attributes.position, f = Math.sin(b.ph) * 0.35; pos.setY(1, f); pos.setY(4, f); pos.needsUpdate = true;
    }
    // fireflies at night near grass
    if (sky.isNight && sky.cur.rain < 0.3 && Math.random() < 0.5) {
      const a = Math.random() * 6.28, d = rand(3, 25), x = p.x + Math.cos(a) * d, z = p.z + Math.sin(a) * d, y = this.terrain.heightAt(x, z);
      if (y > 1.5) this.particles.emit({ pos: new THREE.Vector3(x, y + rand(0.4, 1.8), z), count: 1, life: [2, 4], size: [0.09, 0.09], color: 0xd8ff70, intensity: 3, alpha: [1, 0], sprite: 'glow', add: true, velSpread: 0.3, drag: 0.5, exact: true });
    }
    // mist and spray at the bottom of the waterfall
    if (this.water.fallBase.distanceTo(p) < 160) {
      this.particles.emit({ pos: this.water.fallBase, count: 3, spread: 3, vel: new THREE.Vector3(0, 1.5, 1.5), velSpread: 1.5, life: [1.5, 3], size: [2, 6], color: 0xeef6ff, alpha: [0.35, 0], sprite: 'smoke', drag: 0.8, gravity: -0.3 });
      this.particles.emit({ pos: this.water.fallBase.clone().setY(1.5), count: 4, spread: 3, vel: new THREE.Vector3(0, 4, 2), velSpread: 2.5, life: [0.6, 1.2], size: [0.1, 0.05], color: 0xf0f8ff, alpha: [0.8, 0], sprite: 'drop', gravity: 9 });
      if (Math.random() < 0.3) this.water.ripple(this.water.fallBase.x + rand(-4, 4), this.water.fallBase.z + rand(0, 4), 0.8);
    }
    // chimney smoke
    if (this.village.smokes && Math.random() < 0.5) { const s = pick(this.village.smokes); if (s.distanceTo(p) < 200) this.particles.emit({ pos: s, count: 1, spread: 0.2, vel: new THREE.Vector3(0.3, 1.2, 0.1), life: [3, 6], size: [0.6, 3], color: 0x9a9690, alpha: [0.35, 0], sprite: 'smoke', drag: 0.4 }); }
    // lit monoliths
    for (const m of Object.values(this.village.monoliths)) if (m.lit && m.effect && m.pos.distanceTo(p) < 120) { m.effect(); if (m.orb) { m.orb.position.y = m.pos.y + 0.6 + Math.sin(performance.now() * 0.002) * 0.15; m.orb.rotation.y += dt; } }
    // night wisps (random encounter) after the first fight
    this._wispT = (this._wispT ?? 90) - dt;
    if (this._wispT < 0 && this.quests.done('main1') && sky.isNight) { this._wispT = rand(120, 240); const a = Math.random() * 6.28, c = new THREE.Vector3(p.x + Math.cos(a) * 45, 0, p.z + Math.sin(a) * 45); if (this.terrain.waterAt(c.x, c.z) === null && Math.hypot(c.x, c.z) < 300 && this.enemies.filter((e) => e.alive).length < 3) { this.spawnHollows(c, 2, 'night'); this.hud.toast('⚠ חלולים מסתובבים בחושך בקרבת מקום'); } }
  }
  // what can be interacted with right now
  _interactables() {
    const p = this.player.pos; let best = null, bd = 4.3;
    const B = this.bison;
    if (this.player.mount) return null;   // getting off is in the bison's menu (top left)
    const fw = this.cam.dir(new THREE.Vector3()).setY(0).normalize();
    for (const n of this.npcs) { if (n.hidden || n.downed || n.seat) continue; const d = n.pos.distanceTo(p), pal = (n === this.companion || n === this.companion2) && n.inParty; if (d >= bd || (!pal && d >= 2.8)) continue;
      // the companion walks beside you: only offer to talk when you walk up to her
      if ((n === this.companion || n === this.companion2) && n.inParty && (d > 2.5 || fw.dot(n.pos.clone().sub(p).setY(0).normalize()) < 0.3)) continue;   // (only right next to them: seen from a few metres away, the button kept popping up on the screen)
      bd = d; best = { label: `דבר/י עם ${n.name}`, act: () => this._talk(n) }; }
    for (const f of this.petals) if (!f.taken && f.pos.distanceTo(p) < 2.2) { best = { label: 'קטוף/קטפי עלה ירח', act: () => { f.taken = true; this.scene.remove(f.g); this.inv.add('moonpetal'); this.state.flags['petal' + f.i] = 1; } }; }
    if (!best && this.saga?.on) best = this.saga.interact(p);
    if (!best) best = this.regions?.interact(p) || null;
    if (B?.canMount(p) && !best) best = { label: 'עלה/י על הביזון', act: () => B.mount(this.player) };
    if (this.quests.is('main1', 6) && this.village.heart.position.distanceTo(p) < 4.2) best = { label: 'גע/י באבן־הלב', act: () => this.quests.event('interact', { id: 'heartstone' }) };
    return best;
  }
  _keys() {
    addEventListener('keydown', (e) => {
      if (this.state.phase !== 'playing') return;
      // Tab: tap = next element, hold = ability wheel (slow motion)

      if (this.cinema?.active) return;
      if (e.code === 'Escape' && this.hud.wheelOpen) { this.hud.closeWheel(false); return; }
      if (e.code === 'Escape') { if ($('#menu').classList.contains('show')) this.closeMenu(); else if (!this.dialogue.active && !this.uiBlocking) this.openMenu('map'); }
      if (this.dialogue.active || this.uiBlocking) return;
      const map = { KeyM: 'map', KeyJ: 'quests', KeyK: 'skills', KeyI: 'inv' };
      if (map[e.code]) { if ($('#menu').classList.contains('show') && this.hud.curTab === map[e.code]) this.closeMenu(); else this.openMenu(map[e.code]); }
      if (e.code === 'KeyV' && !$('#menu').classList.contains('show')) this.setFP(this.cam.mode !== 'fp');
      if (e.code === 'KeyB') this.hud.bisonButton?.();
      if (e.code === 'KeyH') { if (!this.inv.use('draught')) this.hud.toast('אין שיקויי ריפוי'); }
    });
    addEventListener('keyup', (e) => {
      if (e.code !== 'Tab' || this.state.phase !== 'playing') return; e.preventDefault(); return;
      clearTimeout(this._tabT);
      if (this.hud.wheelOpen) this.hud.closeWheel(true);
      else if (!this.dialogue.active && !this.uiBlocking && this.progress.cycle(1)) { this.hud.elementChanged(); this.player.stanceT = 1.5; this.audio.play('ui'); }
    });
    document.addEventListener('pointerlockchange', () => { if (!document.pointerLockElement && this.state.phase === 'playing' && !this.dialogue.active && !this.cinema?.active && !this.uiBlocking && !$('#menu').classList.contains('show') && !this.input.isTouch) this.openMenu('map'); });
  }
  openMenu(t) { $('#menu').classList.add('show'); this.hud.tab(t); this.uiBlocking = this.state.phase === 'playing'; this.input.releaseLock(); this.audio.play('uiOpen'); if (this.state.phase === 'playing') this.paused = true; }
  closeMenu() { $('#menu').classList.remove('show'); this.uiBlocking = false; this.paused = false; if (this.state.phase === 'playing') this.input.requestLock(); }
  // ---------------- the frame ----------------
  // draw every effect material once while loading, so the first fireball / shield / Avatar State never stalls
  async _warmup() {
    try {
      const grp = new THREE.Group(), geo = new THREE.SphereGeometry(0.1, 8, 6);
      for (const m of Object.values(this.magic.mat)) if (m?.isMaterial) { const o = new THREE.Mesh(geo, m); o.position.copy(this.player.pos).add(new THREE.Vector3(0, -50, 0)); grp.add(o); }
      const gw = this.magic.grandWarm(this.player.pos.clone().add(new THREE.Vector3(0, -52, 0))); grp.add(gw); { const dc = this.magic.mat.crack.clone(), o = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), dc); o.receiveShadow = true; grp.add(o); } grp.traverse((o) => { o.frustumCulled = false; });   // the great powers' rock, ice, steel and wind (never culled: only what is really drawn gets its final shader)
      this.scene.add(grp);
      // the night's hollows: their shaders compiled now, so the first ones that come out at dusk do not freeze the frame
      const hw = ['wisp', 'stalker'].map((k) => new Hollow(this, k, this.player.pos.clone().add(new THREE.Vector3(0, -55, 0))));
      const bz = this.bison; if (bz) { bz.root.visible = true; bz.root.position.copy(this.player.pos).add(new THREE.Vector3(0, -60, 0)); }
      const av = this.avatar, keep = [...Object.values(av.lines), ...Object.values(av.glows), ...Object.values(av.arrows)].map((r) => r.mesh).concat(av.eyes, av.flares, av.orbs.map((o) => o.m), av.voices.meshes(), this.guard.meshes(), (this.birds || []).map((b) => b.m), this.sky.rainPts ? [this.sky.rainPts] : []);   // birds / rain are hidden at times: compile them now too
      for (const o of keep) o.visible = true; if (this.player.char.cap) this.player.char.setTattooGlow(0.01);
      await this._precompile(53, 56);   // (piece by piece: the rest of this is then quick)
      this.renderer.compile(this.scene, this.camera);
      this.avatar.k = 1; this.avatar.reveal = 1; this.avatar.active = true; this.avatar.update(0.016); this.post.draw(); this.avatar.active = false; this.avatar.k = 0; this.avatar.reveal = 0;   // a real draw uploads every texture now, not on the first use
      for (const o of keep) o.visible = false; this.scene.remove(grp); for (const h of hw) this.scene.remove(h.group); if (bz && !bz.present) bz.root.visible = false; this.avatar._arms(0, 0);
    } catch (e) { console.warn('warmup', e); }
  }
  // Once everyone is in the world (the villagers are made after _warmup): one full draw of EVERYTHING - hidden things
  // shown and nothing culled for that single frame, behind the loading screen - so every shader (main + shadow) is
  // compiled and every texture uploaded now. Otherwise each one was built the first time it came into view (a
  // villager walking out at dawn, a house behind you, a reflection) and that frame froze.
  _pinPrograms() { for (const pr of this.renderer.info.programs || []) if (!pr.__pin) { pr.__pin = 1; pr.usedTimes++; } }
  // p0, p1: the stretch of the loading percentage it moves through (its work is done piece by piece, not in one freeze)
  async _warmAll(p0 = 92, p1 = 95) {
    this.sanctum?._flames();   // the fire of the night attack: made and compiled now, not when it breaks out
    this._recallTier(); let props = null; try { props = this.saga?.warmProps?.(); } catch (e) { console.warn('warmProps', e); }   // the ice, the deep water, the canoe, the ship and the pillar of light of the scenes to come
    this.detail?.showAll(); const shown = [], culled = []; try { this._liteTextures(true); } catch (e) { /* */ }   // phones: shrink first, so the big versions are never uploaded
    try {
      this.scene.traverse((o) => { if (!o.visible) { shown.push(o); o.visible = true; } if (o.frustumCulled) { culled.push(o); o.frustumCulled = false; } });
      await this._precompile(p0, p1);
      this.renderer.compile(this.scene, this.camera);
      this.renderer.shadowMap.needsUpdate = true; this.post.draw();
      // the same people once more as the story's leaders wear them (lit a little from within)
      const wl = this.saga?._warmSoldier; if (wl?.length && this.saga.warmLook) { for (const w of wl) this.saga.warmLook(w.char); this.renderer.compile(this.scene, this.camera); }
    } catch (e) { console.warn('warmAll', e); }
    for (const o of shown) o.visible = false; for (const o of culled) o.frustumCulled = true;
    this.renderer.shadowMap.needsUpdate = true; this._pinPrograms(); props?.();
    const ws = this.saga?._warmSoldier; if (ws) { this.saga._warmSoldier = null; for (const w of ws) { if (LITE) w.remove(); else w.char.removeFrom(this.scene); } }   // (phones: freed entirely - memory is short there)   // his shaders are built (and pinned), his textures uploaded and shared: he can go
  }
  // one breath: the next frame (or a moment, if the page is in the background)
  breath() { return new Promise((r) => { let d = 0; const f = () => { if (!d) { d = 1; r(); } }; requestAnimationFrame(f); setTimeout(f, 120); }); }
  // someone about to step into the game in mid-play: his pictures go to the graphics chip one or two a frame, before he
  // is shown (a squad's fifty all at once froze the frame the night battle began)
  async presend(ch, at) {
    const root = ch.root, seen = new Set(); let n = 0;
    root.traverse((o) => { for (const m of o.material ? [o.material].flat() : []) for (const k in m) if (m[k]?.isTexture && m[k].image) seen.add(m[k]); });
    for (const t of seen) { try { if (this.renderer.properties.get(t).__version === t.version) continue; this.renderer.initTexture(t); } catch (e) { continue; } if (++n % 2 === 0) await this.breath(); }
    if (n % 2) await this.breath();
    // then his parts (some ten of them) are drawn for the first time two a frame, deep under the ground
    const parts = []; root.traverse((o) => { if (o.isMesh && o.visible) { o.visible = false; parts.push(o); } });
    root.position.set(at.x, -80, at.z); this.scene.add(root);
    for (let i = 0; i < parts.length; i++) { parts[i].visible = true; if (i % 2) await this.breath(); }
    await this.breath();
  }
  // the steps a phone goes down when it cannot keep up. Less grass and rarer shadows cost nothing to switch; a new picture
  // size makes every screen buffer anew (a visible hitch), so it waits for a moment nobody sees (see _adapt)
  _tier(n, now = false) {
    const P = this._perf; P.tier = n; const px = (v) => { v = Math.min(v, P.pr); if (P.pr - v > 0.01) { P.want = v; P.wantT = 0; if (now) this._applyPx(); } };
    if (n === 1) { this.vegetation.thin(0.72); this.post.shadowEvery = 5; } else if (n === 2) px(1.2); else if (n === 3) { if (this.post.bloom) this.post.bloom.enabled = false; this.vegetation.thin(0.5); } else if (n === 4) px(1);
  }
  _applyPx() { const P = this._perf; if (!P.want) return; P.pr = P.want; P.want = 0; this.renderer.setPixelRatio(P.pr); this.post.resize(); }
  // what this phone needed last time is set behind the loading screen, so play does not begin with the same hitches again
  // (forgotten after three days, so a slow evening does not lower the picture for good)
  _recallTier() {
    if (!this.input?.isTouch || this._perf) return; const pr = this.renderer.getPixelRatio(); this._perf = { t: 0, sum: 0, n: 0, pr, max: pr, tier: 0 };
    try { const S = JSON.parse(localStorage.getItem('elements_tier') || 'null'); if (S && Date.now() - S.at < 5184e6) for (let i = 1; i <= Math.min(4, S.n); i++) this._tier(i, true); } catch (e) { /* no storage */ }
  }
  // if a device cannot keep up, lower the render resolution a little (and raise it again when it can)
  _adapt(realDt) {
    if (this.state.phase !== 'playing') return; const P = this._perf ||= { t: 0, sum: 0, n: 0, pr: this.renderer.getPixelRatio(), max: this.renderer.getPixelRatio() };
    if (P.want && ((P.wantT += realDt) > 600 || +(this.cinema?.fadeEl?.style.opacity || 0) === 1 || document.hidden || $('#loading')?.classList.contains('show') || this.paused))   // (a new resolution reallocates every buffer - a freeze: only while the screen is black, the game paused, or (at the very latest) after ten minutes) { this._applyPx(); P.t = P.sum = P.n = 0; return; }
    P.sum += realDt; P.n++; P.t += realDt; if (P.t < 2.5) return;
    const avg = P.sum / P.n; P.t = P.sum = P.n = 0;
    // phones: below ~43 pictures a second (after the second step: ~27) for two checks in a row, one step lighter each time
    // (never back up, so it does not jump about)
    if (this.input?.isTouch) {
      if (P.want || (P.tier || 0) >= 4 || avg < ((P.tier || 0) < 2 ? 0.023 : 0.037)) { P.last = 0; return; } if ((P.last = (P.last || 0) + 1) < 2) return; P.last = 0;
      this._tier((P.tier || 0) + 1); try { localStorage.setItem('elements_tier', JSON.stringify({ n: P.tier, at: Date.now() })); } catch (e) { /* no storage */ }
      return;
    }
    // only ever step down (changing the resolution reallocates buffers, which itself stalls), and rarely
    let pr = P.pr; if (avg > 0.045 && (P.last = (P.last || 0) + 1) >= 2) { pr = Math.max(Math.min(this.input?.isTouch ? 1.2 : 1, P.max), pr - 0.1); /* never below 1x (1.4x on phones): lower than that the picture turns blurry */ P.last = 0; } else if (avg <= 0.045) P.last = 0;
    if (Math.abs(pr - P.pr) > 0.01) { P.pr = pr; this.renderer.setPixelRatio(pr); this.post.resize(); }
  }
  // phones and tablets: people's textures at half size (512 → 256) — a quarter of the memory; without it a phone
  // runs out of memory in the busy scenes (the temple battle, the sea) and the browser closes the game
  // (a couple of pictures at a time: shrinking many in one frame froze the game for a moment; `all` = behind a loading screen)
  _liteTextures(all = false) {
    if (this._liteOff) return; if (this._liteT === undefined) { this._liteOff = !(/iPhone|iPad|iPod|Android/i.test(navigator.userAgent) || (navigator.maxTouchPoints > 1 && /Mac/.test(navigator.platform))); this._liteT = 0; if (this._liteOff) return; }
    if (!all && (this._liteT -= 1) > 0) return; this._liteT = 45; let left = all ? Infinity : 2;
    this.scene.traverse((o) => { if (left <= 0 || (!o.isSkinnedMesh && !o.userData.liteTex)) return;
      for (const m of [o.material].flat()) { if (!m) continue; for (const k of ['map', 'normalMap', 'roughnessMap', 'metalnessMap', 'emissiveMap', 'aoMap', 'alphaMap']) { const t = m[k], im = t?.image, mx = k === 'map' && /_head|_opacity/.test(m.name || '') ? 512 : 256; if (!im || t.userData.lite || !(im.width > mx)) continue;
        if (left-- <= 0) { this._liteT = 6; return; }
        t.userData.lite = true; try { t.dispose(); /* the big version leaves the graphics memory */ const c = document.createElement('canvas'), sc = 256 / Math.max(im.width, im.height); c.width = Math.max(1, Math.round(im.width * sc)); c.height = Math.max(1, Math.round(im.height * sc)); c.getContext('2d').drawImage(im, 0, 0, c.width, c.height); t.image = c; t.needsUpdate = true; } catch (e) { /* keep it */ } } } });
  }
  frame() {
    try { this._frame(); } catch (e) { this._oops('frame', e); try { if (!this.__noRender) this.post.draw(); } catch (e2) { /* */ } }
  }
  // one part failing (a character, a scene, the Avatar State…) never stops the rest of the game or the picture: the
  // error is caught there, the frame goes on, and a short note says what failed (so it can be reported and fixed)
  _g(name, f) { try { f(); } catch (e) { this._oops(name, e); } }
  _oops(name, e) {
    const k = name + ':' + (e?.message || e); (this._errSeen ||= new Map()); const n = (this._errSeen.get(k) || 0) + 1; this._errSeen.set(k, n);
    if (n <= 2) console.error('frame error in ' + name + ' (the game goes on)', e);
    if (n === 1 && this.hud?.toast) { const at = String(e?.stack || '').split('\n').find((l) => /\.js/.test(l)) || ''; const f = (at.match(/([\w-]+\.js):(\d+)/) || []).slice(1).join(':'); try { this.hud.toast(`תקלה (${name}): ${String(e?.message || e).slice(0, 70)} ${f}`); } catch (e2) { /* */ } }
  }
  _frame() {
    const now = performance.now(), real = (now - this.last) / 1000; let dt = Math.min(0.05, real); this.last = now;
    try { this._liteTextures(); } catch (e) { this._liteOff = true; }
    if (!this.__fixedDt) this._adapt(Math.min(0.25, real));
    if (this.__fixedDt) dt = this.__fixedDt;
    // a slow frame never slows the game down (no "slow motion"): the world catches up in extra steps without drawing
    // (phones: one extra step at most - three of them made a slow moment even slower, and the next one slower still)
    else { let rem = Math.min(this.input?.isTouch ? 0.09 : 0.15, real); try { while (rem > 0.05) { this.__noRender = true; this.tick(0.04); rem -= 0.04; } } finally { this.__noRender = false; } dt = rem; }
    // behind the loading screen nothing is drawn: the phone's whole strength goes into loading
    // (a saved game setting itself up counts as playing already: still nothing drawn)
    if (this._pacing && (this.state.phase !== 'playing' || this._holdScenes)) { this.__noRender = true; try { this.tick(dt); } finally { this.__noRender = false; } return; }
    this.tick(dt);
  }
  tick(dt) {
    // shaders, once built, stay built: a spell's material freed at the end of its effect used to take its shader
    // with it, so the next cast compiled it all over again (a hitch every time) - pin each program (~200, tiny)
    // (checked every step: an effect can make and free its material in well under a second; ~200 flag reads)
    this._pinPrograms();
    // the view (as last drawn) for "is it on screen?" tests by the cheap-update logic
    { const c = this.camera; (this._pvm ||= new THREE.Matrix4()).multiplyMatrices(c.projectionMatrix, c.matrixWorldInverse); (this.viewFrustum ||= new THREE.Frustum()).setFromProjectionMatrix(this._pvm); }
    const I = this.input, playing = this.state.phase === 'playing' && this.player;
    const raw = dt;   // real time passed, before pausing / slow motion
    if (this.paused) dt = 0;
    dt *= this.timeScale || 1;
    // a blow that lands freezes the world for a split second (the hit is felt), never inside a story scene
    if (this.hitStop > 0) { this.hitStop -= Math.max(raw, 0.004); if (!this.cinema?.active) dt *= 0.07; }
    const focus = playing ? this.player.pos : this.cam.orbit ? this.cam.orbit.center : this.camera.position;
    if (this.state.phase === 'title') this.sky.time = 17.6;   // the opening keeps its golden hour
    this.sky.update(dt, focus);
    this.renderer.toneMappingExposure = damp(this.renderer.toneMappingExposure, this.sky.exposure || 0.55, 2, Math.max(dt, 0.016));
    this.water.update(dt);
    this.snowfall?.update(dt);
    if (playing && dt > 0) {
      if (!this.dialogue.active && !this.uiBlocking && !this.cinema.active) {
        this.interactable = this._interactables();
        if (I.hit('KeyE') && this.interactable) { this.interactable.act(); this.audio.play('ui'); }
      } else this.interactable = null;
      this._g('player', () => this.player.update(dt, I));
      this.guard?.update(dt, I, this.uiBlocking || this.dialogue?.active || this.hud?.wheelOpen || this.cinema?.active);
      this._g('bison', () => this.bison?.update(dt));
      this.player._reseat?.();
      for (const n of this.npcs) this._g('npc', () => n.update(dt, this.player));
      for (let i = this.enemies.length - 1; i >= 0; i--) this._g('enemy', () => { if (!this.enemies[i].update(dt)) this.enemies.splice(i, 1); });
      for (let i = this.enemyProj.length - 1; i >= 0; i--) this._g('shot', () => { if (!this.enemyProj[i].update(dt)) this.enemyProj.splice(i, 1); });
      this._g('quests', () => this.quests.update(dt));
      this._g('saga', () => this.saga?.update(dt));
      this.regions?.update(dt, now() / 1000);
      this.save.update(dt);
      this._companionContext(dt); this._scrapRespawn(dt);
      // NPCs react to spells near them
      for (const z of this.magic.zones) if (z.owner === this.player) for (const n of this.npcs) if (n !== this.companion) n.react?.(z.pos, z.el);
      // quest marker in the world
      const m = this.quests.marker(); const mm = this.markerMesh;
      if (m && m.distanceTo(this.player.pos) > 7 && !this.dialogue.active && !this.cinema.active) { mm.visible = true; mm.position.set(m.x, m.y + 3.2 + Math.sin(now() * 0.003) * 0.25, m.z); mm.rotation.y += dt * 1.5; const d = m.distanceTo(this.camera.position); mm.scale.set(0.8, 1.4, 0.8).multiplyScalar(Math.max(1, d / 25)); } else mm.visible = false;
    }
    if (this.preview && this.state.phase === 'creator') { this.preview.speed = 0; this.preview.grounded = true; this.preview.lookTarget = this.camera.position; this.preview.update(dt, this.camera); }
    this._g('magic', () => this.magic.update(dt));
    this._g('particles', () => this.particles.update(dt));
    this.vegetation.update(dt, playing ? this.player.pos : this.camera.position, playing ? this.player.pos : null);
    this.terrain.outer.update(dt, this.camera.position);
    if (playing) this.cities?.update(dt);
    this.ships?.update(dt);
    this.village.update(dt, now() / 1000, focus);
    this.sanctum?.update(dt, now() / 1000);
    this._ambient(dt);
    if (this.hud?.wheelOpen) { this.hud.wheelMove(I.mouse.dx + I.touch.lookDX, I.mouse.dy + I.touch.lookDY); I.mouse.dx = I.mouse.dy = 0; I.touch.lookDX = I.touch.lookDY = 0; }
    this._g('scene', () => this.cinema?.update(dt || 0.016)); this._g('vision', () => this.broadcast?.update(dt || 0.016));
    if (playing && dt > 0) this._g('avatar', () => this.avatar?.update(dt));   // after everything that moves the hero (scenes, the saddle): the arm tattoos sit on the arms as drawn
    if (playing) this._g('glider', () => this.player.glider?.follow());
    this._g('camera', () => this.cam.update(dt || 0.016, playing ? this.player : null, (playing && !this.uiBlocking && !this.dialogue.active && !this.cinema?.active) || this.state.phase === 'creator' ? I : null));
    if (playing && this.hud) this._g('hud', () => this.hud.update(dt));
    // audio environment
    const p = playing ? this.player.pos : this.camera.position;
    const L = PL.lake, wd = Math.max(0, Math.hypot(p.x - L.x, p.z - L.z) - L.r);
    let fire = 0; for (const z of this.magic.zones) if (z.el === 'fire' && z.pos.distanceTo(p) < 10) fire += 0.5;
    if (this._visionFire) fire += this._visionFire * (this.sanctum?.burning ?? 1);   // the burning Sanctum, heard through the vision
    this._g('audio', () => this.audio.update(dt, { ...this.sky.env(), waterDist: wd, fallDist: this.water.fallBase.distanceTo(p), altitude: Math.max(0, p.y - 10), speed: playing ? this.player.vel.length() : 0, fire, combat: this.enemies.some((e) => e.alive && e.state === 'hunt') }, this.camera));
    // post effects
    this.flash = Math.max(0, this.flash - dt * 2);
    const G = this.post.grade.uniforms; G.uFlash.value = Math.max(this.flash, this.sky.flash * 0.25); G.uHurt.value = playing ? clamp(1 - this.player.hp / 40, 0, 0.8) : 0;
    if (playing && this.input.isTouch) this._g('detail', () => (this.detail ||= new Detail(this)).update(raw));
    if (!this.__noRender) { const off = playing && this.input.isTouch ? this._offscreen() : null; try { this.post.draw(); } finally { if (off) for (const r of off) r.visible = true; off && (off.length = 0); } this.broadcast?.draw(); }
    I.endFrame();
  }
  // phones: people who are not in the picture are left out of this one drawing (every one of them is some ten pieces, and
  // each piece used to be sent to the graphics chip on every frame, seen or not), and their moving parts are not sent
  _offscreen() {
    const c = this.camera, L = this._offL ||= []; L.length = 0; c.updateMatrixWorld();
    const F = (this._offF ||= new THREE.Frustum()).setFromProjectionMatrix((this._offM ||= new THREE.Matrix4()).multiplyMatrices(c.projectionMatrix, c.matrixWorldInverse)), S = this._offS ||= new THREE.Sphere(new THREE.Vector3(), 3);
    const far = this.cinema?.active && c.position.distanceTo(this.player.pos) > 170; this.post.holdShadow = !!far;
    const test = (a) => { const r = a?.char?.root; if (!r || !r.visible) return; S.center.copy(r.position); S.center.y += 1; if (S.center.distanceTo(c.position) > 22 && !F.intersectsSphere(S)) { r.visible = false; L.push(r); } };
    test(this.player); for (const n of this.npcs) test(n); for (const e of this.enemies) test(e);
    return L;
  }
  _companionContext(dt) {
    const c = this.companion || {}, p = this.player.pos; if (!c.inParty && !this.companion2?.inParty) return; c.bark ||= () => {};
    // (the companions no longer chat among themselves or remark on the road: they speak in the story's scenes and
    //  when Arin talks to them)
    return;
    this._ctxT = (this._ctxT || 0) - dt; if (this._ctxT > 0) return; this._ctxT = 3;
    if (Math.hypot(p.x - PL.lake.x, p.z - PL.lake.z) < PL.lake.r + 8) c.bark('lake');
    if (this.water.fallBase.distanceTo(p) < 40) c.bark('falls');
    if (this.sky.isNight) c.bark('night');
    if (this.sky.cur.rain > 0.5) c.bark('rain');
    const t = this.companion2; if (t?.inParty) { if (Math.hypot(p.x - PL.lake.x, p.z - PL.lake.z) < PL.lake.r + 8) t.bark('lake'); if (this.water.fallBase.distanceTo(p) < 40) t.bark('falls'); if (this.sky.isNight) t.bark('night'); if (this.sky.cur.rain > 0.5) t.bark('rain'); }
  }
}
const now = () => performance.now();
function mulberry(seed) { let a = seed; return () => { a |= 0; a = (a + 0x6d2b79f5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }

// one failing piece (a model that did not load, a bad promise) is logged, never allowed to stop the game
addEventListener('error', (e) => console.error('error (the game goes on):', e.message, e.filename, e.lineno));
addEventListener('unhandledrejection', (e) => { console.error('unhandled (the game goes on):', e.reason); e.preventDefault(); });
new Game();
