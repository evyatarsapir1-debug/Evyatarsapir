// Radio net: messages queue one after another (nobody talks over anyone), each with a squelch in and out, the
// speaker's name, subtitles, and - if the browser has a Hebrew voice - spoken aloud. People close to you speak
// without the radio (subtitle at the bottom, the jaw moves).
export class Radio {
  constructor(game) { this.game = game; this.q = []; this.cur = null; this.t = 0; this.el = document.getElementById('radio'); this.sub = document.getElementById('subtitle'); this.log = []; }
  // who: { name, call, voice, human, hq } ; text ; o: { pri, dur, local }
  say(who, text, o = {}) {
    if (!text) return;
    if (this.game.quiet && !o.force) return;   // the open world: nobody talks - just the fighting
    if (o.pri) this.q.unshift({ who, text, o }); else this.q.push({ who, text, o });
    if (this.q.length > 6) this.q.length = 6;
  }
  clear() { this.q.length = 0; this.cur = null; this.el.innerHTML = ''; this.sub.innerHTML = ''; window.speechSynthesis?.cancel(); }
  get busy() { return !!this.cur || this.q.length > 0; }
  update(dt) {
    const G = this.game;
    if (this.cur) {
      this.t -= dt; if (this.t > 0) return;
      if (!this.cur.o.local) G.audio.squelch(true);
      this.cur = null; this.sub.innerHTML = '';
      this.gap = 0.35;
    }
    if ((this.gap -= dt) > 0) return;
    const m = this.q.shift(); if (!m) return;
    this.cur = m; const dur = m.o.dur || Math.max(2.2, m.text.length * 0.068); this.t = dur;
    const name = m.who.call ? `${m.who.name} (${m.who.call})` : m.who.name;
    {
      if (!m.o.local) { G.audio.squelch(false); G.audio.radioBed?.(dur); }
      const d = document.createElement('div'); d.className = 'rmsg' + (m.who.hq ? ' hq' : '') + (m.o.local ? ' local' : ''); d.innerHTML = `<b>${name}:</b>${m.text}`;
      this.el.appendChild(d); while (this.el.children.length > 4) this.el.firstChild.remove();
      setTimeout(() => d.classList.add('out'), (dur + 5) * 1000); setTimeout(() => d.remove(), (dur + 6) * 1000);
    }
    this.log.push(`${name}: ${m.text}`);
    m.who.human?.say(dur * 0.9);
    G.audio.say(m.text, m.who.voice ?? 0, m.who.rate ?? 1.08, m.who.pitch ?? 1);
  }
}
