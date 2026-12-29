/* The bits only the installed app needs: offline copy, keeping the screen awake, and how to put it on a home screen. */
(function () {
'use strict';
var alone = matchMedia('(display-mode: standalone), (display-mode: fullscreen)').matches || navigator.standalone === true, ua = navigator.userAgent, ios = /iPhone|iPad|iPod/.test(ua) || /Macintosh/.test(ua) && navigator.maxTouchPoints > 1, touch = matchMedia('(pointer:coarse)').matches, ask = null, bar = null;
var kept = function (k, v) { try { if (v === undefined) return localStorage.getItem(k); localStorage.setItem(k, v); } catch (e) { } return null; };
/* a new version downloads by itself, then this offers it. One tap swaps over, and a match on the go is picked up where it was. Left alone, it is used the next time the app is opened from cold */
var SW = navigator.serviceWorker, reg = null, upd = null, ready = false, later = false, going = false, looked = Date.now(), had = !!(SW && SW.controller);
function calm() { var a = document.getElementById('app'), g = window.__fives || {}, i = document.getElementById('invb'); return a.dataset.mode !== 'match' && a.dataset.edit !== '1' && a.dataset.look !== '1' && !g.N && !(i && !i.hidden); } // not during a match, while waiting for one, or in the middle of drawing or editing
function offer() { ready = true; if (upd || later || going) return; upd = document.createElement('div'); upd.id = 'upd'; upd.hidden = true; upd.setAttribute('role', 'region'); upd.setAttribute('aria-label', 'Update'); upd.innerHTML = '<p role="status"><b>Update ready</b><span>It only takes a second.</span></p><button class="btn go">Update</button><button class="btn">Later</button>'; var b = upd.querySelectorAll('button'); b[0].onclick = take; b[1].onclick = function () { later = true; upd.remove(); upd = null; tidy(); }; document.body.appendChild(upd);
  if (reg && reg.waiting && window.MessageChannel) { var c = new MessageChannel(); c.port1.onmessage = function (e) { if (upd && typeof e.data === 'string' && e.data) upd.querySelector('span').textContent = e.data; }; reg.waiting.postMessage('news', [c.port2]); } tidy(); }
function take() { if (going) return; going = true; var b = upd.querySelectorAll('button'); b[0].textContent = 'Updating'; b[0].disabled = b[1].disabled = true; if (reg && reg.waiting) { reg.waiting.postMessage('go'); setTimeout(function () { location.reload(); }, 5000); } else location.reload(); }
function tidy() { if (upd) upd.hidden = !going && !calm(); if (bar) bar.hidden = !!upd || document.getElementById('app').dataset.mode !== 'menu'; }
function look(soon) { if (!reg || ready || document.hidden || navigator.onLine === false || !soon && Date.now() - looked < 60000) return; looked = Date.now(); reg.update().catch(function () { }); }
if (SW && (location.protocol === 'https:' || /^(localhost|127\.)/.test(location.hostname))) {
  /* opened with one already downloaded and waiting: swap straight away, before anybody has started anything. Once only, so it can never go round in circles */
  var once = function (v) { try { if (v === undefined) return sessionStorage.getItem('bafa27.swap'); v ? sessionStorage.setItem('bafa27.swap', v) : sessionStorage.removeItem('bafa27.swap'); } catch (e) { return '1'; } return null; };
  var fresh = function () { if (once() || performance.now() > 8000 || !calm()) return false; once('1'); return once() === '1' && (going = true); };
  if (had) SW.getRegistration().then(function (r) { if (r && r.waiting && fresh()) { reg = r; r.waiting.postMessage('go'); setTimeout(function () { going = false; }, 6000); } }).catch(function () { });
  /* or the helper has already moved on, and this page is the old one */
  if (had && window.BV && window.MessageChannel) { var vc = new MessageChannel(); vc.port1.onmessage = function (e) { if (e.data === window.BV) once(''); else if (!going) { if (fresh()) location.reload(); else offer(); } }; SW.controller.postMessage('ver', [vc.port2]); }
  addEventListener('load', function () { SW.register('sw.js').then(function (r) { reg = r; if (r.waiting && had && !going) offer(); r.addEventListener('updatefound', function () { var w = r.installing; if (w) w.addEventListener('statechange', function () { if (w.state === 'installed' && SW.controller) offer(); }); }); }).catch(function () { }); });
  SW.addEventListener('controllerchange', function () { if (going) location.reload(); else if (had) offer(); had = true; }); // had: the very first install is not an update
  document.addEventListener('visibilitychange', function () { look(); }); setInterval(look, 600000); setInterval(function () { if (upd) tidy(); }, 700);
}
/* the screen stays on while a match is being played, or waited for */
var lock = null, want = function () { var a = document.getElementById('app'); return a && (a.dataset.mode === 'match' || window.__fives && window.__fives.N) && !document.hidden; };
function awake() { if (!navigator.wakeLock) return; if (want() && !lock) navigator.wakeLock.request('screen').then(function (l) { lock = l; l.addEventListener('release', function () { lock = null; }); }).catch(function () { }); else if (!want() && lock) { lock.release().catch(function () { }); lock = null; } }
setInterval(awake, 4000); document.addEventListener('visibilitychange', awake);
/* how to install it. Shown until it is installed or waved away */
function show(text, act, go) { if (alone || bar || kept('bafa27.bar') === '1') return; bar = document.createElement('div'); bar.id = 'inst'; bar.setAttribute('role', 'region'); bar.setAttribute('aria-label', 'Install the app'); var p = document.createElement('p'); p.innerHTML = text; bar.appendChild(p); if (act) { var b = document.createElement('button'); b.className = 'btn go'; b.textContent = act; b.onclick = go; bar.appendChild(b); } var x = document.createElement('button'); x.className = 'x'; x.setAttribute('aria-label', 'Close'); x.innerHTML = '<svg viewBox="0 0 20 20" aria-hidden="true"><path d="M4 4l12 12M16 4 4 16" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round"/></svg>'; x.onclick = function () { kept('bafa27.bar', '1'); hide(); }; bar.appendChild(x); document.body.appendChild(bar); tidy(); }
function hide() { if (bar) { bar.remove(); bar = null; } }
addEventListener('beforeinstallprompt', function (e) { e.preventDefault(); ask = e; show('<b>Get the app</b>Full screen, and it works with no signal.', 'Install', function () { ask.prompt(); ask.userChoice.then(function () { hide(); ask = null; }); }); });
addEventListener('appinstalled', function () { kept('bafa27.bar', '1'); hide(); });
if (ios && touch && !alone) setTimeout(function () { show('<b>Get the app</b>Tap <svg class="sh" viewBox="0 0 20 24" aria-label="Share"><path d="M10 15V2M5.5 6 10 1.6 14.5 6M6 10H2.5v12h15V10H14" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"/></svg> then Add to Home Screen. It opens full screen.'); }, 1200);
/* only on the menu */
new MutationObserver(tidy).observe(document.getElementById('app'), { attributes: true, attributeFilter: ['data-mode'] });
})();
