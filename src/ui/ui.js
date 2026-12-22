// The few controls, bound to the markup in index.html.
const $ = (id) => document.getElementById(id);
const ICON = {
  play: '<svg viewBox="0 0 24 24"><path d="M7 4.5v15l13-7.5z"/></svg>',
  pause: '<svg viewBox="0 0 24 24"><path d="M6 4.5h4v15H6zM14 4.5h4v15h-4z"/></svg>',
  sound: '<svg viewBox="0 0 24 24"><path d="M4 9v6h4l5 4.5v-15L8 9zm12.2-1.6-1.2 1.2a4.8 4.8 0 0 1 0 6.8l1.2 1.2a6.5 6.5 0 0 0 0-9.2z"/></svg>',
  muted: '<svg viewBox="0 0 24 24"><path d="M4 9v6h4l5 4.5v-15L8 9zm11.6.4-1.2 1.2 1.4 1.4-1.4 1.4 1.2 1.2 1.4-1.4 1.4 1.4 1.2-1.2-1.4-1.4 1.4-1.4-1.2-1.2-1.4 1.4z"/></svg>',
};
const SCREENS = ['loading', 'start', 'film', 'ride'];
const HELP = '<b>A D</b> or arrows carve up and down · <b>W</b> pump for speed · <b>space</b> crouch, drop deeper · <b>mouse</b> look · <b>C</b> camera · <b>R</b> restart · <b>esc</b> frees the mouse';

export function createUI() {
  const bar = $('loading').querySelector('i'), label = $('loading').querySelector('p'), mutes = [...document.querySelectorAll('.mute')], hint = $('hint'), tube = $('tube'), secs = tube.querySelector('b'), under = tube.querySelector('small');
  let said = '', used = 0, was = '';
  const say = (html) => { if (html !== said) { said = html; if (html) hint.innerHTML = html; hint.classList.toggle('gone', !html); } };
  const ui = {
    // the ride needs a keyboard: without one the page offers the film only
    keys: !matchMedia('(pointer: coarse) and (hover: none)').matches,
    loading(f, text) { bar.style.transform = `scaleX(${f})`; label.textContent = text; },
    show(name) { for (const s of SCREENS) $(s).hidden = s !== name; used = 0; said = ''; },
    paused(p) { $('pause').innerHTML = p ? ICON.play : ICON.pause; $('pause').setAttribute('aria-label', p ? 'play' : 'pause'); },
    muted(m) { for (const b of mutes) { b.innerHTML = m ? ICON.muted : ICON.sound; b.setAttribute('aria-label', m ? 'sound on' : 'sound off'); } },
    progress(t, length) {
      $('track').querySelector('i').style.transform = `scaleX(${Math.min(1, t / length)})`;
      const c = `${Math.floor(t / 60)}:${String(Math.floor(t % 60)).padStart(2, '0')}`;
      if (c !== was) $('clock').textContent = was = c;
    },
    idle(yes) { $('film').classList.toggle('idle', yes); },
    view(name) { $('look').querySelector('span').textContent = name; },
    /** The one line of help until it is no longer needed, what went wrong, and the time in the barrel. */
    riding(ride, touched, dt) {
      if (touched) used += dt;
      say(ride.down > 0.5 ? ride.why : used < 7 ? HELP : '');
      const on = ride.tube > 1 && ride.down === 0, s = ride.tube.toFixed(1);
      tube.classList.toggle('on', on);
      if (on && secs.textContent !== s) { secs.textContent = s; const best = ride.best > ride.tube + 0.05 ? `seconds in the barrel · best ${ride.best.toFixed(1)}` : 'seconds in the barrel'; if (under.textContent !== best) under.textContent = best; }
    },
    bind(on) {
      const click = (id, fn) => $(id).addEventListener('click', (e) => { e.currentTarget.blur(); fn(); });
      click('play', on.watch); click('take', on.ride); click('pause', on.toggle); click('toride', on.ride); click('again', on.watch); click('look', on.look); click('reset', on.reset);
      for (const b of mutes) b.addEventListener('click', (e) => { e.currentTarget.blur(); on.mute(); });
      $('track').addEventListener('click', (e) => { const r = e.currentTarget.getBoundingClientRect(); on.seek((e.clientX - r.left) / r.width); });
    },
  };
  if (!ui.keys) { $('take').hidden = $('toride').hidden = true; $('about').textContent += ' riding it yourself needs a computer with a keyboard.'; }
  ui.paused(false);
  ui.muted(false);
  return ui;
}
export function showFallback() { for (const s of [...SCREENS, 'view']) $(s).hidden = true; $('fallback').hidden = false; }
export function hideAll() { for (const s of SCREENS) $(s).hidden = true; }
