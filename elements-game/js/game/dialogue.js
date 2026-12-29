import * as THREE from 'three';
import { fetchRetry } from '../core/net.js';
import { onTap } from '../ui/tap.js';
// does this line teach how to play - a button, a key, a control? (those must be read to the end: no skip)
export function mustRead(en = '', he = '') {
  return /\b(press|tap|hold down|button|joystick|swipe)\b/i.test(en) || /(^|[\s(])(?![AI]\b)[A-Z](?=[\s,.)!])/.test(en) || /לחצ|לחץ|כפתור|הקש|ג׳ויסטיק/.test(he);
}
const LITE_V = typeof matchMedia !== 'undefined' && matchMedia('(pointer: coarse)').matches;   // phones keep fewer voice banks in memory
// Conversations as scenes: English voice acting with Hebrew subtitles and English names (the browser's speech synthesis, a different voice / pitch / pace for
// each character), subtitles (English + Hebrew translation), lips and jaw moving with the words, expressions and
// gestures, cinematic over-the-shoulder camera shots that cut between speakers, letterbox bars, and answer choices that
// change what happens next (flags, relationships, story choices).
export class Voice {
  constructor(game) {
    this.game = game; this.ok = 'speechSynthesis' in window; this.voices = []; this.heVoices = []; this.enabled = true;
    if (this.ok) {
      const load = () => { const all = speechSynthesis.getVoices(); this.voices = all.filter((v) => /^en/i.test(v.lang)); this.heVoices = all.filter((v) => /^(he|iw)/i.test(v.lang)); }; this._load = load; load(); speechSynthesis.onvoiceschanged = load;
      // iPhone / iPad: speech works only after it is first started from a touch, so the first tap anywhere unlocks it
      const unlock = () => { if (this._unlocked) return; this._unlocked = true; try { const u = new SpeechSynthesisUtterance(' '); u.volume = 0; speechSynthesis.speak(u); speechSynthesis.resume(); } catch (e) { /* no speech */ } load(); };
      for (const ev of ['pointerdown', 'touchend', 'keydown', 'click']) addEventListener(ev, unlock, { capture: true, passive: true });
      // the recorded narration (an audio element plays even when speech synthesis is silent, e.g. in an iPhone app's web view)
      this.clip = new Audio(); this.clip.preload = 'auto'; this.clip.setAttribute('playsinline', ''); this._nar = {};
      fetchRetry('assets/voice/narration.json', { as: 'json', timeout: 15000 }).then((j) => { this._nar = j; }).catch(() => {});
      this._banks = new Map(); this._dlgP = fetchRetry('assets/voice/dialogue.json', { as: 'json', tries: 10, timeout: 20000 }).then((j) => { this._dlg = j; this._bank(0).catch(() => {}); }).catch(() => {});
      // iPhone: the audio element may only play after it was started from a touch, so every touch until it worked starts it silently
      const SIL = 'data:audio/wav;base64,UklGRiQAAABXQVZFZm10IBAAAAABAAEAQB8AAIA+AAACABAAZGF0YQAAAAA=';
      const unlockClip = () => { if (this._clipOk || this._clipBusy) return; const c = this.clip; c.src = SIL; c.muted = true; const p = c.play(); if (p?.then) p.then(() => { c.pause(); c.muted = false; this._clipOk = true; }).catch(() => { c.muted = false; }); else { c.muted = false; this._clipOk = true; } };
      for (const ev of ['pointerdown', 'touchend', 'click', 'keydown']) addEventListener(ev, unlockClip, { capture: true, passive: true });
      // coming back to the page: the speech engine can be left paused
      document.addEventListener('visibilitychange', () => { if (!document.hidden) try { speechSynthesis.resume(); } catch (e) { /* */ } });
    }
  }
  // a voice that matches the speaker: women get women's voices, men men's; novelty voices are never used
  _pick(gender, idx = 0, list = this.voices, kid = false) {
    const V = list.filter((v) => !/bells|bubbles|zarvox|whisper|trinoids|wobble|organ|cellos|bahh|boing|albert|bad news|good news|hysterical|superstar|jester/i.test(v.name)); if (!V.length) return list[0] || null;
    const fem = /female|samantha|victoria|karen|moira|tessa|fiona|zira|susan|serena|allison|ava|kate|libby|sonia|hazel|aria|jenny|emma|amy|nicky|martha|catherine|kathy|vicki|agnes|sandy|shelley|flo|grandma|joanna|salli|kimberly|ivy|kendra|natasha|olivia|ruth|michelle|ana\b/i;
    const mal = /\bmale|daniel|alex\b|fred|george|oliver|ryan|guy|david|mark|james|thomas|arthur|rishi|aaron|brian|christopher|eric|gordon|junior|ralph|reed|rocko|eddy|grandpa|lee|matthew|joey|justin|kevin|william|liam|andrew|roger|steffan/i;
    const isF = (v) => fem.test(v.name) && !/\bmale/i.test(v.name), isM = (v) => mal.test(v.name) && !/female/i.test(v.name);
    let L = V.filter(gender === 'f' ? isF : isM);
    if (kid) { const k = V.filter((v) => /junior|justin|ivy|kevin/i.test(v.name)); if (k.length) L = k; }
    if (!L.length) L = V.filter((v) => !(gender === 'f' ? isM : isF)(v));
    if (!L.length) L = V;
    const pref = L.filter((v) => /natural|neural|online|google|premium|enhanced/i.test(v.name)); if (pref.length) L = pref.concat(L.filter((v) => !pref.includes(v)));
    return L[idx % L.length];
  }
  // speak a line as a character, in English (the subtitles carry the Hebrew); resolves when finished (or after a
  // reading-time estimate without speech)
  speak(actor, text, opts = {}) {
    const g = this.game; let line = String(text || ''); try { if (g.dialogue?._fmt && /\{/.test(line)) line = g.dialogue._fmt(line); } catch (e) { /* not ready yet */ }
    if (!line.trim()) return Promise.resolve();
    const on = this.enabled && g.audio.vol.master > 0;
    // the narrator's lines are recorded: played from the file, and only if that fails spoken by the browser
    // (just after loading, the list of recorded lines may still be on its way: wait for it, rather than give the line
    // to the browser's own speech voice - that one differs from the recording, and from one visit to the next)
    if (on && !this._dlg && this._dlgP && !actor?.narrator && !opts._waited) return Promise.race([this._dlgP, new Promise((r) => setTimeout(r, 9000))]).then(() => this.speak(actor, text, { ...opts, _waited: true }));
    if (actor?.narrator) { const k = Voice.key(line); if (on && this._nar?.[k]) return this._playSrc(`assets/voice/n_${k}.mp3`, this._nar[k], null, actor, line, opts); return this._speakTTS(actor, line, opts); }
    // every other line is recorded too, in that character's own voice (the hero: a boy's or a girl's)
    if (on && this._dlg) {
      const hero = actor === g.player, keys = hero ? [(g.state?.hero?.gender === 'female' ? 'hf|' : 'h|') + line] : [line, (actor?.voice?.g || 'm') + '|' + line];
      for (const t of keys) { const k = Voice.key(t); if (this._dlg[k] !== undefined) return this._playBank(this._dlg[k], k, actor, line, opts); }
      (this.missing ||= new Set()).add(line);
    }
    return this._speakTTS(actor, line, opts);
  }
  static key(t) { let x = 5381; for (let i = 0; i < t.length; i++) x = (Math.imul(x, 33) ^ t.charCodeAt(i)) >>> 0; return x.toString(16).padStart(8, '0'); }
  // every pack is brought down in the background soon after the game starts and kept (off the page's own memory), so a
  // line deep in the story never waits for the network - on a phone it could fail there and the scene went by in silence
  _blob(b) { const M = this._blobs ||= new Map(); let p = M.get(b); if (!p) { p = fetchRetry(`assets/voice/dlg_${b}.json`, { as: 'blob', tries: 8, timeout: 30000 }); p.catch(() => M.delete(b)); M.set(b, p); } return p; }
  async _warm() {
    if (this._warming || !this._dlg) return; this._warming = true; const all = [...new Set(Object.values(this._dlg))].sort((a, b) => a - b);
    for (let pass = 0; pass < 3; pass++) for (const b of all) { if (this._blobs?.has(b)) continue; try { await this._blob(b); } catch (e) { /* next pass */ } await new Promise((r) => setTimeout(r, 2500)); }
  }
  // the recordings come in packs of about sixty lines, fetched when first needed (and the next pack ahead of time)
  _bank(b) {
    let p = this._banks.get(b);
    if (!p) {
      p = this._blob(b).then((x) => new Response(x).json()); p.catch(() => this._banks.delete(b));
      this._banks.set(b, p);
      if (this._banks.size > (LITE_V ? 2 : 4)) { const old = this._banks.keys().next().value; if (old !== b) { this._banks.get(old)?.then((B) => { for (const v of Object.values(B)) if (v.url) URL.revokeObjectURL(v.url); }, () => {}); this._banks.delete(old); } }
    } else { this._banks.delete(b); this._banks.set(b, p); }
    return p;
  }
  async _playBank(b, k, actor, line, opts) {
    const id = (this._seq = (this._seq || 0) + 1); this._cancelRes?.();
    let B = null; const nextB = b + 1;
    const ch = actor?.char; if (ch) ch.speaking = true;
    let cancel; const stopped = new Promise((r) => { cancel = r; }); this._cancelRes = () => { this._seq++; cancel('stop'); };
    try { B = await Promise.race([this._bank(b), stopped, new Promise((r) => setTimeout(() => r(null), 25000))]); } catch (e) { B = null; }   // (a pack can take a while on a phone: waiting for the real voice beats the speech engine, which is silent in an iPhone app)
    if (Object.values(this._dlg).includes(nextB)) this._bank(nextB).catch(() => {});
    if (id !== this._seq || B === 'stop') { if (ch) ch.speaking = false; return; }   // another line started meanwhile
    const E = B?.[k];
    if (!E) { if (ch) ch.speaking = false; return this._speakTTS(actor, line, opts); }
    if (!E.url) { const bin = atob(E[0]), u8 = new Uint8Array(bin.length); for (let i = 0; i < bin.length; i++) u8[i] = bin.charCodeAt(i); E.url = URL.createObjectURL(new Blob([u8], { type: u8[0] === 0x52 ? 'audio/wav' : 'audio/mpeg' })); E[0] = ''; }   // (the text copy is let go once the sound exists)
    return this._playSrc(E.url, E[1], E[2], actor, line, opts);
  }
  // a line in the Avatar's voice is reworked by the game's own sound engine first, where it can be made truly huge
  async _playBoom(src, dur, env, actor, line, opts) {
    const A = this.game.audio, id = this._seq = (this._seq || 0) + 1; this._cancelRes?.(); this._seq = id; let V = null;
    try { V = await Promise.race([fetch(src).then((r) => r.arrayBuffer()).then((ab) => A.avatarVoice(ab)), new Promise((r) => setTimeout(() => r(null), 4000))]); } catch (e) { console.warn('avatar voice', e); V = null; }
    if (id !== this._seq) return; if (!V) return this._playSrc(src, dur, env, actor, line, { ...opts, plain: true });
    const out = this._playSrc(V.url, V.dur, env, actor, line, { ...opts, plain: true, ready: V.rate }); out.then(() => setTimeout(() => URL.revokeObjectURL(V.url), 2000)); return out;
  }
  // the second way, when the sound element will not start: the same recording through the game's sound engine
  async _playWeb(src, env, actor) {
    const A = this.game.audio; if (!A.ready || A.ctx.state !== 'running') return false;
    const id = this._seq = (this._seq || 0) + 1; let buf; try { const ab = await (await fetch(src)).arrayBuffer(); buf = await new Promise((r, j) => { const p = A.ctx.decodeAudioData(ab, r, j); p?.catch?.(j); }); } catch (e) { return false; }
    if (id !== this._seq) return true; const ch = actor?.char, s = A.ctx.createBufferSource(), g = A.ctx.createGain(); s.buffer = buf; g.gain.value = 1.2; s.connect(g); g.connect(A.master); const t0 = A.ctx.currentTime; s.start(); if (ch) ch.speaking = true;
    await new Promise((res) => { const lip = setInterval(() => { if (ch && env) ch.lipAmp = (+env[Math.floor((A.ctx.currentTime - t0) * 20)] || 0) / 9; }, 40); let over = false; const end = () => { if (over) return; over = true; clearInterval(lip); clearTimeout(tm); try { s.stop(); } catch (e) { /* */ } if (ch) { ch.speaking = false; ch.lipAmp = null; } res(); }, tm = setTimeout(end, buf.duration * 1000 + 120); this._cancelRes = end; });
    return true;
  }
  // plays a recording on the shared audio element; the speaker's lips follow the loudness of the voice
  _playSrc(src, dur, env, actor, line, opts) {
    if (opts.boom && !opts.plain && this.game.audio.ready) return this._playBoom(src, dur, env, actor, line, opts);
    this._cancelRes?.(); try { speechSynthesis.cancel(); } catch (e) { /* */ }
    return new Promise((res) => {
      const c = this.clip, ch = actor?.char; let over = false, started = false;
      this._clipBusy = true; this.game.audio.duck?.(true); if (ch) { ch.speaking = true; ch.lipAmp = env ? 0 : null; }
      const lip = env && ch ? setInterval(() => { const i = Math.floor(c.currentTime * 20 * lipR); /* (the recording's own time, at any playback speed) */ ch.lipAmp = started ? (+env[i] || 0) / 9 : 0; }, 40) : 0;
      const boom = !!opts.boom && !opts.ready, rate = boom ? 0.8 : 1, lipR = opts.ready || 1, echoes = [];
      try { c.preservesPitch = c.webkitPreservesPitch = !boom; c.playbackRate = rate; } catch (e) { /* */ }
      const end = (fallback) => { if (over) return; over = true; clearTimeout(guard); clearTimeout(stall); clearInterval(lip); this.game.audio.duck?.(false); c.onended = c.onerror = c.onplaying = null; this._clipBusy = false;
        for (const a of echoes) { try { a.pause(); } catch (e) { /* */ } } try { c.playbackRate = 1; c.preservesPitch = c.webkitPreservesPitch = true; } catch (e) { /* */ }
        if (ch) { ch.speaking = false; ch.lipAmp = null; }
        if (fallback && !started) this._playWeb(src, env, actor).then((ok) => (ok ? null : this._speakTTS(actor, line, opts))).then(res); else res(); };
      // (a phone sometimes says it is playing and never moves: after two silent seconds the other way is tried)
      const stall = /^blob:/.test(src) ? setTimeout(() => { if (!over && !(c.currentTime > 0)) { started = false; try { c.pause(); } catch (e) { /* */ } end(true); } }, 2200) : 0;
      // the safety timer counts from when the sound really starts (a slow start used to cut the line short and leave it
      // playing under the next one)
      let guard = setTimeout(() => { try { c.pause(); } catch (e) { /* */ } end(!started); }, (dur || 6) * 1000 / rate + 20000);
      c.onplaying = () => { c.onplaying = null; clearTimeout(guard); guard = setTimeout(() => { try { c.pause(); } catch (e) { /* */ } end(false); }, (dur || 6) * 1000 / rate + 3000); };
      this._cancelRes = () => { try { c.pause(); } catch (e) { /* */ } end(false); };
      c.onended = () => end(false); c.onerror = () => end(true);
      c.muted = false; c.volume = Math.min(1, (opts.volume ?? 1) * this.game.audio.vol.master * 1.1); c.src = src;
      const p = c.play(); if (p?.then) p.then(() => { started = true; this._clipOk = true; }).catch(() => end(true)); else started = true;
      // (no extra audio elements for the deep voice: on an iPhone a second sound element can take the sound away from the game)
    });
  }
  _speakTTS(actor, line, { volume = 1, interrupt = true, boom = false } = {}) {
    const g = this.game, hero = actor === g.player;
    // the hero is a twelve-year-old: a young voice, high and quick (a girl's voice for a heroine)
    const V = hero ? (g.state?.hero?.gender === 'female' ? { g: 'f', pitch: 1.35, rate: 1.06, idx: 0, kid: true } : { g: 'm', pitch: 1.6, rate: 1.08, idx: 0, kid: true }) : (actor?.voice || {});
    const ch = actor?.char, words = line.split(/\s+/).length, est = 900 + words * 330 / (V.rate || 1);
    if (ch) ch.speaking = true;
    const done = () => { if (ch) ch.speaking = false; };
    if (this.ok && !this.voices.length) this._load?.();
    if (!this.ok || !this.enabled || g.audio.vol.master === 0) {
      return new Promise((res) => { this._timer = setTimeout(() => { done(); res(); }, est); this._cancelRes = () => { clearTimeout(this._timer); done(); res(); }; });
    }
    const busy = speechSynthesis.speaking || speechSynthesis.pending;
    if (interrupt && busy) speechSynthesis.cancel();
    return new Promise((res) => {
      const u = new SpeechSynthesisUtterance(line);
      const gen = V.g || 'm', voice = this._pick(gen, V.idx || 0, this.voices, V.kid);
      if (voice) u.voice = voice; u.lang = voice?.lang || 'en-US'; u.rate = V.rate ?? 1;
      // if no voice of the right kind exists, the pitch carries it (a man's voice raised for a woman, and back)
      const vf = voice && /samantha|victoria|karen|moira|tessa|fiona|zira|susan|serena|allison|ava|kate|libby|sonia|hazel|aria|jenny|emma|amy|nicky|martha|catherine|female/i.test(voice.name);
      let pitch = V.pitch ?? 1; if (voice && gen === 'f' && !vf) pitch *= 1.35; if (voice && gen === 'm' && vf && !V.kid) pitch *= 0.7;
      u.pitch = Math.max(0.1, Math.min(2, pitch));
      if (hero && (g.avatar?.k > 0.5 || boom)) { u.pitch *= boom ? 0.45 : 0.7; u.rate *= boom ? 0.8 : 0.9; }   // the Avatar State deepens the hero's voice
      u.volume = Math.min(1, volume * g.audio.vol.master * 1.1);
      // a line always lasts at least its reading time: on iPhone the speech engine sometimes reports an error or an
      // end at once (or the retry below cancels the first try), and the scene then raced through the lines unheard
      const t0 = performance.now(), minMs = 700 + words * 300 / (V.rate || 1);
      let finished = false; const finNow = () => { if (finished) return; finished = true; clearTimeout(guard); clearTimeout(this._minT); done(); res(); };
      const fin = () => { if (finished) return; const left = minMs - (performance.now() - t0); if (left > 50) { clearTimeout(this._minT); this._minT = setTimeout(finNow, left); } else finNow(); };
      let started = false, retrying = false;
      u.onstart = () => { started = true; retrying = false; };
      u.onend = fin; u.onerror = (e) => { if (retrying && /cancel|interrupt/.test(e?.error || '')) return; fin(); };
      u.onboundary = () => { if (ch) ch.wordPulse = 0.18; };
      const guard = setTimeout(fin, est * 2.2 + 2000);
      this._u = u;   // kept: an utterance that is garbage-collected never reports its end
      this._cancelRes = () => { clearTimeout(retry); speechSynthesis.cancel(); finNow(); };
      // Safari drops an utterance spoken right after cancel(): a short pause first; and if it never starts, once more
      const go = () => { if (finished) return; try { speechSynthesis.resume(); speechSynthesis.speak(u); } catch (e) { fin(); } };
      const retry = setTimeout(() => { if (!started && !finished) { retrying = true; speechSynthesis.cancel(); setTimeout(() => { go(); setTimeout(() => { retrying = false; }, 900); }, 80); } }, 1600);
      if (interrupt && busy) setTimeout(go, 90); else go();
    });
  }
  stop() { this._cancelRes?.(); }
  // a short remark heard in the world (subtitle at the bottom, voice by distance)
  bark(actor, en, he, talk) {
    // only the companions travelling with the hero remark on things (the townsfolk's passing remarks stay quiet)
    const g = this.game; if (!(actor?.inParty || talk) || g.dialogue.active || g.cinema?.active || g._banterOn) return;
    const d = actor.pos ? actor.pos.distanceTo(g.player.pos) : 0; if (d > 25) return;
    if (talk) this.stop();
    g.hud?.subtitle(actor.name, en, he, 3.5 + en.split(' ').length * 0.25);
    if (talk || !this._barking) { this._barking = true; this.speak(actor, en, { volume: Math.max(0.15, 1 - d / 25), interrupt: false }).then(() => { this._barking = false; }); }
  }
}

export class Dialogue {
  constructor(game) { this.game = game; this.active = false; this.el = document.getElementById('dialogue'); onTap(() => { if (this.active && this.canSkip && !this.game.cinema?.avatarHeld) this._skipRes?.(); }); }
  // tree: { start, nodes: { id: { who, en, he, next, choices:[{en,he,next,do,if}], anim, face, do, cam } } }; actors: { id: npc|player }
  async run(tree, actors) {
    // story talks (several lines) are heard to the end; only a passing one-line chat can be tapped past
    this.canSkip = Object.keys(tree.nodes || {}).length <= 1;
    const g = this.game; if (this.active) return; this.active = true; g.input.releaseLock();
    document.body.classList.add('cinematic'); g.cam.prevMode = g.cam.mode;
    const hero = g.player;
    let id = tree.start, last = null;
    for (const a of Object.values(actors)) if (a && a !== hero && a.talking !== undefined) a.talking = true;
    // a group (three or more people): the talk opens on a wide shot of all of them, then cuts to each speaker in turn
    this._group = Object.values(actors).filter((a) => a && a !== hero && a.char); this._wide = this._group.length >= 3; this._shotN = 0;
    // a comfortable distance: if the hero walked right up to someone, they take a step back first
    { const F = actors[tree.focus] || Object.values(actors).find((a) => a && a !== hero);
      if (F?.pos && !hero.mount && !hero.scripted) {
        const d = hero.pos.clone().sub(F.pos).setY(0), dist = d.length(), want = 2.4;
        if (dist < want) { if (dist < 0.05) d.set(Math.sin(F.yaw || 0), 0, Math.cos(F.yaw || 0)); else d.divideScalar(dist);
          const to = F.pos.clone().addScaledVector(d, want), from = hero.pos.clone(), t0 = performance.now();
          const ok = !g.collision?.blocked?.(to.x, to.z);
          if (ok) await new Promise((res) => { const step = () => { const k = Math.min(1, (performance.now() - t0) / 350), e = k * (2 - k); hero.pos.x = from.x + (to.x - from.x) * e; hero.pos.z = from.z + (to.z - from.z) * e; if (k < 1) requestAnimationFrame(step); else res(); }; step(); });
        } } }
    // face each other
    try {
      while (id && id !== 'end') {
        const N = tree.nodes[id]; if (!N) break;
        if (N.if && !N.if(g)) { id = N.else || N.next; continue; }
        N.do?.(g);
        const who = N.who === 'hero' ? hero : actors[N.who] || null;
        const listener = who === hero ? (actors[tree.focus] || Object.values(actors).find((a) => a && a !== hero)) : hero;
        if (who) this._shot(who, listener, N.cam);
        if (who?.char) { who.char.play(N.anim === undefined ? (who === hero ? null : 'talk') : N.anim, 0.4); who.char.smile = N.face === 'smile' ? 1 : 0; who.char.browUp = N.face === 'surprised' || N.face === 'concern' ? 1 : 0; }
        if (last && last !== who && last.char) { last.char.play(null); }
        last = who;
        if (N.en) {
          const en = this._fmt(N.en), he = this._fmt(N.he || '');
          const name = who === hero ? g.state.hero.name : who?.nameEn || who?.name || N.nameEn || N.name || '';
          this._show(name, en, he, null);
          const spoken = g.voice.speak(who || { voice: N.voice || { g: 'f', pitch: 0.8, rate: 0.85 } }, en, { he });
          // a line that explains how to play (a button, a key) is never skipped: missed, the player is left not knowing what to do
          const must = mustRead(N.en, N.he), skip = must ? new Promise(() => {}) : this._waitSkip();
          await Promise.race([this._voiced(spoken, he || en).then(() => this._delay(N.choices ? 0 : 250)), skip]);   // as long as the voice (the reading time only without one)
          g.voice.stop(); this._cleanupSkip?.();
        }
        if (N.choices) {
          const opts = N.choices.filter((c) => !c.if || c.if(g));
          const pick = await this._choose(opts);
          pick.do?.(g);
          if (pick.say !== false && pick.en) {   // the hero says the chosen line
            this._shot(hero, actors[tree.focus] || listener);
            this._show(g.state.hero.name, this._fmt(pick.en), this._fmt(pick.he || ''), null);
            await Promise.race([this._voiced(g.voice.speak(hero, this._fmt(pick.en), { he: this._fmt(pick.he || '') }), this._fmt(pick.he || pick.en)).then(() => this._delay(200)), this._waitSkip()]); g.voice.stop(); this._cleanupSkip?.();
          }
          id = pick.next;
        } else id = N.next;
      }
    } finally {
      for (const a of this._lookers || []) a.talkLook = null; this._lookers = null;
      for (const a of Object.values(actors)) { if (a && a.talking !== undefined) a.talking = false; if (a?.char) { a.char.play(null); a.char.smile = 0; a.char.browUp = 0; a.char.speaking = false; } }
      this.el.classList.remove('show'); if (!this.game?.cinema?.active) document.body.classList.remove('cinematic');
      g.cam.endCine(); this.active = false; g.input.wantLock && g.input.requestLock();
      tree.onEnd?.(g);
    }
  }
  _fmt(s) { const st = this.game.state, e = this.game.progress?.start; return String(s || '').replace(/\{name\}/g, st.hero.name).replace(/\{element\}/g, ELN[e]?.en || '').replace(/\{elementHe\}/g, ELN[e]?.he || ''); }
  _shot(who, listener, kind) {
    const g = this.game; if (!who?.char || !listener?.char) return;
    if (this._wide && !kind) { this._wide = false;
      const grp = [...this._group, g.player], c = new THREE.Vector3(); for (const a of grp) c.add(a.pos); c.divideScalar(grp.length);
      let r = 0; for (const a of grp) r = Math.max(r, a.pos.distanceTo(c));
      if (r < 9) {   // the hero's back to us, the whole circle before him
        const back = g.player.pos.clone().sub(c).setY(0); if (back.lengthSq() < 0.01) back.set(0, 0, 1); back.normalize();
        const pos = c.clone().addScaledVector(back, r + 4.2); pos.y = c.y + 2.6; const gy = g.terrain.heightAt(pos.x, pos.z) + 1.2; if (pos.y < gy) pos.y = gy;
        const look = c.clone(); look.y += 1.2; g.cam.setCine(pos, look);
        for (const a of this._group) { a.talkLook = a === who ? g.player.char.headPos : who.char.headPos; (this._lookers ||= new Set()).add(a); } g.player.talkLook = who === g.player ? this._group[0]?.char.headPos || null : who.char.headPos;   // (the speaker looks at the hero, not at their own face)
        return; } }
    const sh = who.char.headPos, lh = listener.char.headPos;
    const d = sh.clone().sub(lh).setY(0); const dist = d.length(); d.normalize();
    const right = { x: -d.z, z: d.x };
    const wide = kind === 'wide' || dist > 6;
    this._shotN = (this._shotN || 0) + 1;
    let pos, look;
    if (who !== g.player && listener === g.player && this._shotN % 2 === 0 && !wide && dist <= 2.4) {   // (only two standing close: in a circle both faces fell out of the side shot)
      // a two-shot from the side: the other speaks, and we see the hero's face listening and reacting
      const mid = sh.clone().lerp(lh, 0.5); pos = mid.clone(); pos.x += right.x * 1.25; pos.z += right.z * 1.25; pos.y += 0.05;
      look = mid.clone().lerp(lh, 0.25); look.y -= 0.08;
    } else if (!wide && dist > 2.4) {
      // farther apart (a circle of people): a closer single on the speaker, from the listener's side, so the face fills the
      // picture instead of a small figure past the listener's shoulder
      pos = sh.clone().addScaledVector(d, -Math.min(1.75, dist * 0.55)); pos.x += right.x * 0.38; pos.z += right.z * 0.38; pos.y += 0.04;
      look = sh.clone(); look.y -= 0.05;
    } else {
      pos = lh.clone().addScaledVector(d, wide ? -2.5 : -0.62); pos.x += right.x * (wide ? 1.6 : 0.42); pos.z += right.z * (wide ? 1.6 : 0.42); pos.y += wide ? 0.6 : 0.08;
      look = sh.clone(); look.y -= 0.06;
    }
    if (pos.y < g.terrain.heightAt(pos.x, pos.z) + 0.4) pos.y = g.terrain.heightAt(pos.x, pos.z) + 0.4;
    g.cam.setCine(pos, look);
    // everyone in the talk looks at the hero and turns to him (nobody gazes off to the side); the hero looks at
    // whoever is speaking
    // the speaker looks at the one spoken to; everyone else (the hero too) looks at the speaker. Bodies stay turned to
    // the hero (nobody turns away or gazes off to the side mid-talk)
    const hero = g.player; (this._lookers ||= new Set()).add(who); this._lookers.add(listener); for (const a of this._group || []) this._lookers.add(a);
    for (const a of this._lookers) { if (a === hero) continue; a.talkLook = a === who ? lh : sh; if (a.yaw !== undefined && a.pos) a.faceYaw = Math.atan2(hero.pos.x - a.pos.x, hero.pos.z - a.pos.z); }
    hero.talkLook = who === hero ? lh : sh;
    if (who === g.player || listener === g.player) { const o = who === g.player ? listener : who; if (o?.pos) g.player.yaw = Math.atan2(o.pos.x - g.player.pos.x, o.pos.z - g.player.pos.z); }
  }
  _show(name, en, he) {
    const el = this.el; el.classList.add('show');
    el.querySelector('.d-name').textContent = name; el.querySelector('.d-en').textContent = he ? '' : en; el.querySelector('.d-he').textContent = he;
    el.querySelector('.d-choices').innerHTML = ''; el.querySelector('.d-next').style.display = 'none';
  }
  _delay(ms) { return new Promise((r) => setTimeout(r, ms)); }
  // the time a line stays up at the least, whatever the voice does (a voice that fails or ends at once - the speech
  // engine in an iPhone app - used to send the lines flying past unread): about a word every third of a second
  _read(t) { const n = String(t || '').length; return this._delay(Math.min(9000, 1400 + n * 62)); }
  // a line said aloud: over when the voice is over (a real recording: no extra wait after it). Only a voice that failed,
  // is turned off or ended at once leaves the subtitle up for its reading time
  _voiced(spoken, t) { const t0 = performance.now(), n = String(t || '').length, want = Math.min(9000, 1400 + n * 62);
    return Promise.resolve(spoken).catch(() => {}).then(() => { const el = performance.now() - t0; if (el > 900) return; return this._delay(Math.max(0, want - el)); }); }
  // a tap anywhere on the screen (or space) skips the current line - one line at a time, never the whole talk
  _waitSkip() { this._cleanupSkip?.(); return new Promise((res) => { const t0 = performance.now(); this._skipRes = (now) => { if (!now && performance.now() - t0 < 350) return; this._skipRes = null; this.game.audio.play('ui'); res(); }; this._cleanupSkip = () => { this._skipRes = null; }; }); }
  _choose(opts) {
    const box = this.el.querySelector('.d-choices'); box.innerHTML = ''; this.el.querySelector('.d-next').style.display = 'none';
    return new Promise((res) => {
      const done = (o) => { removeEventListener('keydown', key); box.innerHTML = ''; this.game.audio.play('ui'); res(o); };
      opts.forEach((o, i) => {
        const b = document.createElement('button'); b.className = 'choice';
        b.innerHTML = `<span class="ck">${i + 1}</span>${o.he ? '' : `<span class="cen">${this._fmt(o.en)}</span>`}<span class="che">${this._fmt(o.he || '')}</span>`;
        b.onclick = (e) => { e.stopPropagation(); done(o); }; box.appendChild(b);
      });
      const key = (e) => { const n = parseInt(e.key, 10); if (n >= 1 && n <= opts.length) done(opts[n - 1]); };
      addEventListener('keydown', key);
    });
  }
}
const ELN = { water: { en: 'water', he: 'מים' }, fire: { en: 'fire', he: 'אש' }, earth: { en: 'earth', he: 'אדמה' }, air: { en: 'air', he: 'אוויר' } };
