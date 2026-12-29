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
function tidy() { if (upd) upd.hidden = !going && !calm(); if (bar) bar.hidden = !!upd || !!sheet || document.getElementById('app').dataset.mode !== 'menu'; }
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
/* getting it onto a home screen. A strip on the menu says so, and a sheet shows how on the phone they've got.
   Waved away, the strip is back after three days, three times at most. The sheet opens by itself after somebody has finished a match, then leaves them alone for a week, twice at most. It's always in Options */
var IN = (/Instagram/.exec(ua) || /FBAN|FBAV|FB_IAB/.exec(ua) && ['Facebook'] || /TikTok|musical_ly|Bytedance/i.exec(ua) && ['TikTok'] || /Snapchat/.exec(ua) || /LinkedInApp/.exec(ua) && ['LinkedIn'] || /Twitter/.exec(ua) && ['X'] || /; wv\)/.exec(ua) && ['another app'] || [])[0] || '', droid = /Android/.test(ua), pad = ios && !/iPhone|iPod/.test(ua), ver = +(/Version\/(\d+)/.exec(ua) || [])[1] || 0, DAY = 864e5, sheet = null, done = false;
var num = function (k) { return +kept('bafa27.' + k) || 0; }, put = function (k, v) { kept('bafa27.' + k, String(v)); };
var kind = function () { return alone ? '' : ask ? 'ask' : IN && (ios || droid) ? 'in' : ios && touch ? 'ios' : droid ? 'menu' : ''; }, eager = function () { var k = kind(); return k && k !== 'menu'; };
var svg = function (d, l, b) { return '<svg class="gi" viewBox="0 0 24 24" ' + (l ? 'role="img" aria-label="' + l + '"' : 'aria-hidden="true"') + '><path d="' + d + '" fill="' + (b ? 'currentColor' : 'none') + '" stroke="currentColor" stroke-width="' + (b ? 0 : 2) + '" stroke-linecap="round" stroke-linejoin="round"/></svg>'; }, SHARE = svg('M12 15V3M8 6.8 12 2.8l4 4M8 10H5.5v11h13V10H16', 'Share'), DOTS = svg('M3.6 12a1.9 1.9 0 1 0 3.8 0 1.9 1.9 0 1 0-3.8 0M10.1 12a1.9 1.9 0 1 0 3.8 0 1.9 1.9 0 1 0-3.8 0M16.6 12a1.9 1.9 0 1 0 3.8 0 1.9 1.9 0 1 0-3.8 0', 'three dots', 1), DOTV = svg('M12 3.6a1.9 1.9 0 1 0 0 3.8 1.9 1.9 0 1 0 0-3.8M12 10.1a1.9 1.9 0 1 0 0 3.8 1.9 1.9 0 1 0 0-3.8M12 16.6a1.9 1.9 0 1 0 0 3.8 1.9 1.9 0 1 0 0-3.8', 'three dots', 1), PLUS = svg('M4 7a3 3 0 0 1 3-3h10a3 3 0 0 1 3 3v10a3 3 0 0 1-3 3H7a3 3 0 0 1-3-3zM12 8.4v7.2M8.4 12h7.2'), TICK = svg('M5 12.5l4.5 4.5L19 7.5');
/* what to tap, on this phone */
function steps() {
  var A = '<b>Add to Home Screen</b> ' + PLUS;
  if (kind() === 'in') return ['Tap the ' + DOTS + ' in the corner', 'Tap <b>Open in external browser</b>. It might say Open in ' + (ios ? 'Safari' : 'Chrome'), 'The game shows you the rest from there'];
  if (droid) return ['Tap the ' + DOTV + ' at the top of your browser', 'Tap <b>Add to Home screen</b>', 'Tap <b>Install</b>'];
  if (/CriOS/.test(ua)) return ['Tap ' + SHARE + ' in the address bar', 'Scroll down and tap ' + A, 'Tap <b>Add</b>'];
  if (/FxiOS|EdgiOS|OPiOS|OPT\/|DuckDuckGo/.test(ua)) return ['Open the browser’s menu and tap <b>Share</b> ' + SHARE, 'Scroll down and tap ' + A, 'Tap <b>Add</b>'];
  if (pad) return ['Tap ' + SHARE + ' at the top of Safari', 'Tap ' + A, 'Tap <b>Add</b>'];
  return ver >= 26 ? ['Tap the ' + DOTS + ' next to Safari’s address bar', 'Tap <b>Share</b> ' + SHARE, 'Scroll down and tap ' + A + '. If it’s not there, tap <b>View More</b> first', 'Leave <b>Open as Web App</b> on, then tap <b>Add</b>'] : ['Tap ' + SHARE + ' at the bottom of Safari', 'Scroll down and tap ' + A, 'Tap <b>Add</b>'];
}
function shut() { if (!sheet) return; sheet.remove(); sheet = null; tidy(); if (sheetBack && sheetBack.focus && document.contains(sheetBack)) sheetBack.focus({ preventScroll: true }); }
var sheetBack = null;
function open(auto) {
  var k = kind(); if (!k || sheet) return; if (auto) { put('ga.n', num('ga.n') + 1); put('ga.t', Date.now()); } sheetBack = document.activeElement; var note = k === 'ios' && window.homeNote ? homeNote() : null;
  sheet = document.createElement('div'); sheet.id = 'ga'; sheet.setAttribute('role', 'dialog'); sheet.setAttribute('aria-modal', 'true'); sheet.setAttribute('aria-labelledby', 'gaH');
  sheet.innerHTML = '<div class="gb"><div class="gt"><img src="icons/192.png" alt="" width="64" height="64"><h2 id="gaH">' + (k === 'in' ? 'You’re inside ' + (IN === 'another app' ? 'another app' : IN) : 'Put it on your home screen') + '</h2></div>' + (k === 'in' ? '<p>It works better in your own browser. You can sign in properly, and put it on your home screen like any other app.</p>' : '<ul><li>' + TICK + 'Opens full screen, straight from its own icon</li><li>' + TICK + 'Works with no signal</li><li>' + TICK + 'Buzzes you when a mate wants a game</li></ul>') + (k === 'ask' ? '<button class="btn go big" id="gaY">Add it</button>' : (k === 'in' && droid ? '<button class="btn go big" id="gaC">Open in Chrome</button><p class="mut">If that does nothing:</p>' : '') + '<ol>' + steps().map(function (t) { return '<li><span>' + t + '</span></li>'; }).join('') + '</ol>') + (k === 'in' ? '<button class="btn' + (ios ? ' go big' : '') + '" id="gaL">Copy the link</button>' : '') + (note ? '<div class="gn"><p>' + note.t + '</p>' + (note.b ? '<button class="lnk" id="gaS">' + note.b + '</button>' : '') + '</div>' : '') + '<button class="btn" id="gaN">' + (k === 'ask' ? 'Not now' : 'Done') + '</button></div>';
  document.body.appendChild(sheet); tidy(); var g = function (i) { return document.getElementById(i); }; g('gaN').onclick = shut; sheet.onclick = function (e) { if (e.target === sheet) shut(); }; sheet.onkeydown = function (e) { if (e.key === 'Escape') { e.stopPropagation(); shut(); } if (e.key === 'Tab') { var B = sheet.querySelectorAll('button'), a = B[0], z = B[B.length - 1]; if (e.shiftKey && document.activeElement === a) { e.preventDefault(); z.focus(); } else if (!e.shiftKey && document.activeElement === z) { e.preventDefault(); a.focus(); } } };
  if (g('gaS')) g('gaS').onclick = function () { sheetBack = null; shut(); note.go(); }; if (g('gaY')) g('gaY').onclick = install; if (g('gaC')) g('gaC').onclick = function () { location.href = 'intent://' + location.host + location.pathname + '#Intent;scheme=https;package=com.android.chrome;end'; };
  if (g('gaL')) g('gaL').onclick = function () { var b = g('gaL'), u = location.origin + location.pathname, ok = function () { b.textContent = 'Copied. Paste it into ' + (ios ? 'Safari' : 'Chrome'); }, no = function () { var i = document.createElement('input'); i.value = u; i.readOnly = true; b.after(i); i.focus(); i.select(); try { if (document.execCommand('copy')) { i.remove(); ok(); } } catch (e) { } }; try { navigator.clipboard.writeText(u).then(ok, no); } catch (e) { no(); } };
  (g('gaY') || g('gaC') || g('gaN')).focus({ preventScroll: true });
}
function install() { var a = ask; if (!a) return; a.prompt(); a.userChoice.then(function (r) { if (r && r.outcome === 'accepted') { ask = null; done = true; hide(); } shut(); }).catch(shut); }
function strip() {
  if (bar || !eager() || num('bar.n') >= 3 || Date.now() - num('bar.t') < 3 * DAY || kept('bafa27.got') === '1') return; var k = kind(); bar = document.createElement('div'); bar.id = 'inst'; bar.setAttribute('role', 'region'); bar.setAttribute('aria-label', 'Put it on your home screen');
  bar.innerHTML = '<img src="icons/192.png" alt="" width="40" height="40"><p><b>' + (k === 'in' ? 'You’re inside ' + IN : 'Put it on your home screen') + '</b>' + (k === 'in' ? 'Open it in your own browser.' : 'Opens full screen.') + '</p><button class="btn go">' + (k === 'ask' ? 'Add it' : 'Show me') + '</button><button class="x" aria-label="Close"><svg viewBox="0 0 20 20" aria-hidden="true"><path d="M4 4l12 12M16 4 4 16" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round"/></svg></button>';
  bar.querySelector('.go').onclick = function () { ask ? install() : open(); }; bar.querySelector('.x').onclick = function () { put('bar.t', Date.now()); put('bar.n', num('bar.n') + 1); hide(); }; document.body.appendChild(bar); tidy();
}
function hide() { if (bar) { bar.remove(); bar = null; } }
/* back on the menu with a match behind them: a good moment to ask */
function moment() { if (sheet || upd || !eager() || kept('bafa27.got') === '1' || !num('fin') || num('ga.n') >= 2 || Date.now() - num('ga.t') < 7 * DAY || document.getElementById('app').dataset.mode !== 'menu') return; setTimeout(function () { if (document.getElementById('app').dataset.mode === 'menu' && !document.hidden && calm() && !sheet && !upd) open(true); }, 1100); }
addEventListener('beforeinstallprompt', function (e) { e.preventDefault(); ask = e; hide(); strip(); });
addEventListener('appinstalled', function () { kept('bafa27.got', '1'); ask = null; done = true; hide(); shut(); });
if (alone) kept('bafa27.got', '1'); else setTimeout(strip, 1200);
window.GetApp = { can: function () { return !!kind() && !done; }, open: function () { open(); }, fin: function () { put('fin', num('fin') + 1); }, inside: function () { return kind() === 'in' ? IN : ''; } };
/* only on the menu */
new MutationObserver(function () { tidy(); moment(); }).observe(document.getElementById('app'), { attributes: true, attributeFilter: ['data-mode'] });
})();
