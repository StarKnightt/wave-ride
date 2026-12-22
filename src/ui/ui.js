// The menus and the few things on screen while riding, bound to the markup in index.html.
const $ = (id) => document.getElementById(id);
const ICON = {
  play: '<svg viewBox="0 0 24 24"><path d="M7 4.5v15l13-7.5z"/></svg>',
  pause: '<svg viewBox="0 0 24 24"><path d="M6 4.5h4v15H6zM14 4.5h4v15h-4z"/></svg>',
  sound: '<svg viewBox="0 0 24 24"><path d="M4 9v6h4l5 4.5v-15L8 9zm12.2-1.6-1.2 1.2a4.8 4.8 0 0 1 0 6.8l1.2 1.2a6.5 6.5 0 0 0 0-9.2z"/></svg>',
  muted: '<svg viewBox="0 0 24 24"><path d="M4 9v6h4l5 4.5v-15L8 9zm11.6.4-1.2 1.2 1.4 1.4-1.4 1.4 1.2 1.2 1.4-1.4 1.4 1.4 1.2-1.2-1.4-1.4 1.4-1.4-1.2-1.2-1.4 1.4z"/></svg>',
};
const SCREENS = ['loading', 'start', 'film', 'ride', 'paused', 'over', 'controls'];
const HELP = '<b>A D</b> carve up and down · <b>W</b> pump for speed · <b>space</b> crouch, drop deeper · <b>mouse</b> look · <b>esc</b> menu';

/** Lays the loader's letters exactly over the title of the main menu, so that one turns into the other. */
function placeTitle() {
  const start = $('start'), h1 = start.querySelector('h1'), about = $('about'), hidden = start.hidden;
  start.style.visibility = 'hidden';
  start.hidden = false;
  const css = getComputedStyle(h1), size = parseFloat(css.fontSize), box = h1.getBoundingClientRect(), below = about.getBoundingClientRect();
  const lines = h1.innerHTML.split(/<br\s*\/?>/), marks = [];
  h1.innerHTML = lines.map((t) => `<i style="display:inline-block;width:0;height:0"></i>${t}`).join('<br>');
  for (const m of h1.querySelectorAll('i')) marks.push(m.getBoundingClientRect());
  h1.innerHTML = lines.join('<br>');
  start.hidden = hidden;
  start.style.visibility = '';
  document.querySelector('#letters g').innerHTML = lines.map((t, k) => `<text x="${marks[k].left}" y="${marks[k].bottom}" style="font-size:${size}px;letter-spacing:${css.letterSpacing}">${t}</text>`).join('');
  const top = marks[0].bottom - size * 0.86, end = marks[marks.length - 1].bottom + size * 0.06;
  Object.assign($('tide').style, { left: `${box.left - size * 0.05}px`, top: `${top}px`, width: `${size * 3}px`, height: `${end - top}px` });
  Object.assign($('loading').querySelector('p').style, { left: `${below.left}px`, top: `${below.top + 2}px` });
}

export function createUI() {
  const level = document.querySelector('#tide .level'), label = $('loading').querySelector('p span'), percent = $('loading').querySelector('p b'), sea = $('sea'), mutes = [...document.querySelectorAll('.mute')], hint = $('hint'), tube = $('tube'), secs = tube.querySelector('b'), under = tube.querySelector('small'), pace = $('speed').querySelector('b');
  let said = '', used = 0, was = '', now = 'loading', kmh = 0, shown = '';
  const say = (html) => { if (html !== said) { said = html; if (html) hint.innerHTML = html; hint.classList.toggle('gone', !html); } };
  const items = () => [...$(now).querySelectorAll('.menu button')].filter((b) => !b.hidden);
  const ui = {
    // the ride needs a keyboard: without one the page offers the film only
    keys: !matchMedia('(pointer: coarse) and (hover: none)').matches,
    loading(f, text) { level.style.transform = `translateY(${104 - 120 * f}%)`; sea.style.transform = `translateY(${72 - 40 * f}%)`; percent.textContent = `${Math.round(f * 100)}%`; label.textContent = text; },
    /** One screen at a time. first: which entry of its menu is chosen. */
    show(name, first = 0) {
      if (now === 'loading' && name !== 'loading') {
        removeEventListener('resize', placeTitle);
        $('loading').classList.add('gone');
        setTimeout(() => { $('loading').hidden = true; }, 1050);
      }
      now = name;
      for (const s of SCREENS) if (s !== 'loading') $(s).hidden = s !== name;
      document.body.dataset.screen = name;
      if (name === 'ride') { used = 0; said = ''; shown = ''; tube.classList.remove('on'); }
      items()[first]?.focus({ preventScroll: true });
    },
    /** Arrow keys in a menu. */
    move(by) { const all = items(); if (all.length) all[(Math.max(0, all.indexOf(document.activeElement)) + by + all.length) % all.length].focus({ preventScroll: true }); },
    /** Enter with nothing chosen takes the first entry. */
    get chosen() { return items().includes(document.activeElement); },
    first() { items()[0]?.click(); },
    paused(p) { $('pause').innerHTML = p ? ICON.play : ICON.pause; $('pause').setAttribute('aria-label', p ? 'play' : 'pause'); },
    muted(m) { for (const b of mutes) { if (b.classList.contains('round')) { b.innerHTML = m ? ICON.muted : ICON.sound; b.setAttribute('aria-label', m ? 'sound on' : 'sound off'); } else b.textContent = m ? 'sound: off' : 'sound: on'; } },
    progress(t, length) {
      $('track').querySelector('i').style.transform = `scaleX(${Math.min(1, t / length)})`;
      const c = `${Math.floor(t / 60)}:${String(Math.floor(t % 60)).padStart(2, '0')}`;
      if (c !== was) $('clock').textContent = was = c;
    },
    idle(yes) { $('film').classList.toggle('idle', yes); },
    view(name) { $('look').querySelector('span').textContent = name; $('look').classList.toggle('on', name !== 'pov'); },
    best(s) { const b = $('best'); b.hidden = !(s > 0.5); b.querySelector('b').textContent = `${s.toFixed(1)} s`; },
    /** The one line of help until it is no longer needed, the speed and the time in the barrel. */
    riding(ride, touched, dt) {
      if (touched) used += dt;
      say(used < 7 && ride.down === 0 ? HELP : '');
      kmh += (ride.speed * 3.6 - kmh) * Math.min(1, dt * 6);
      const k = String(Math.round(kmh));
      if (k !== shown) pace.textContent = shown = k;
      const on = ride.tube > 1 && ride.down === 0, s = ride.tube.toFixed(1);
      tube.classList.toggle('on', on);
      if (on && secs.textContent !== s) { secs.textContent = s; const best = ride.best > ride.tube + 0.05 ? `seconds in the barrel · best ${ride.best.toFixed(1)}` : 'seconds in the barrel'; if (under.textContent !== best) under.textContent = best; }
    },
    /** What the last ride came to. */
    over({ why, run, best, record }) {
      $('why').textContent = why;
      $('run').textContent = `${run.toFixed(1)} s`;
      $('top').textContent = `${best.toFixed(1)} s`;
      $('fresh').hidden = !record;
      ui.show('over', -1);
    },
    bind(on) {
      const click = (id, fn) => $(id).addEventListener('click', (e) => { e.currentTarget.blur(); fn(); });
      for (const [id, fn] of Object.entries({ play: on.watch, take: on.ride, pause: on.toggle, toride: on.ride, resume: on.resume, restart: on.again, again: on.again, quit: on.home, leave: on.home, how: on.controls, how2: on.controls, back: on.back })) click(id, fn);
      for (const b of mutes) b.addEventListener('click', () => on.mute());
      for (const b of document.querySelectorAll('.menu button')) b.addEventListener('pointerenter', () => b.focus({ preventScroll: true }));
      $('track').addEventListener('click', (e) => { const r = e.currentTarget.getBoundingClientRect(); on.seek((e.clientX - r.left) / r.width); });
    },
  };
  if (!ui.keys) { for (const id of ['take', 'toride', 'how']) $(id).hidden = true; $('about').textContent += ' riding it yourself needs a computer with a keyboard.'; }
  ui.paused(false);
  ui.muted(false);
  placeTitle();
  addEventListener('resize', placeTitle);
  return ui;
}
export function showFallback() { for (const s of [...SCREENS, 'view']) $(s).hidden = true; $('fallback').hidden = false; }
export function hideAll() { for (const s of SCREENS) $(s).hidden = true; }