/* The bits only the installed app needs: offline copy, keeping the screen awake, and how to put it on a home screen. */
(function () {
'use strict';
var alone = matchMedia('(display-mode: standalone), (display-mode: fullscreen)').matches || navigator.standalone === true, ua = navigator.userAgent, ios = /iPhone|iPad|iPod/.test(ua) || /Macintosh/.test(ua) && navigator.maxTouchPoints > 1, touch = matchMedia('(pointer:coarse)').matches, ask = null, bar = null;
var kept = function (k, v) { try { if (v === undefined) return localStorage.getItem(k); localStorage.setItem(k, v); } catch (e) { } return null; };
if ('serviceWorker' in navigator && location.protocol === 'https:' || /^(localhost|127\.)/.test(location.hostname)) addEventListener('load', function () { navigator.serviceWorker.register('sw.js').catch(function () { }); });
/* the screen stays on while a match is being played */
var lock = null, want = function () { var a = document.getElementById('app'); return a && a.dataset.mode === 'match' && !document.hidden; };
function awake() { if (!navigator.wakeLock) return; if (want() && !lock) navigator.wakeLock.request('screen').then(function (l) { lock = l; l.addEventListener('release', function () { lock = null; }); }).catch(function () { }); else if (!want() && lock) { lock.release().catch(function () { }); lock = null; } }
setInterval(awake, 4000); document.addEventListener('visibilitychange', awake);
/* how to install it. Shown until it is installed or waved away */
function show(text, act, go) { if (alone || bar || kept('bafa27.bar') === '1') return; bar = document.createElement('div'); bar.id = 'inst'; bar.setAttribute('role', 'region'); bar.setAttribute('aria-label', 'Install the app'); var p = document.createElement('p'); p.innerHTML = text; bar.appendChild(p); if (act) { var b = document.createElement('button'); b.className = 'btn go'; b.textContent = act; b.onclick = go; bar.appendChild(b); } var x = document.createElement('button'); x.className = 'x'; x.setAttribute('aria-label', 'Close'); x.innerHTML = '<svg viewBox="0 0 20 20" aria-hidden="true"><path d="M4 4l12 12M16 4 4 16" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round"/></svg>'; x.onclick = function () { kept('bafa27.bar', '1'); hide(); }; bar.appendChild(x); document.body.appendChild(bar); }
function hide() { if (bar) { bar.remove(); bar = null; } }
addEventListener('beforeinstallprompt', function (e) { e.preventDefault(); ask = e; show('<b>Get the app</b>Full screen, and it works with no signal.', 'Install', function () { ask.prompt(); ask.userChoice.then(function () { hide(); ask = null; }); }); });
addEventListener('appinstalled', function () { kept('bafa27.bar', '1'); hide(); });
if (ios && touch && !alone) setTimeout(function () { show('<b>Get the app</b>Tap <svg class="sh" viewBox="0 0 20 24" aria-label="Share"><path d="M10 15V2M5.5 6 10 1.6 14.5 6M6 10H2.5v12h15V10H14" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"/></svg> then Add to Home Screen. It opens full screen.'); }, 1200);
/* out of the way during a match */
new MutationObserver(function () { if (bar) bar.hidden = document.getElementById('app').dataset.mode === 'match'; }).observe(document.getElementById('app'), { attributes: true, attributeFilter: ['data-mode'] });
})();
