/* When a raw .bww/.bmw file is opened in a tab, replace the plain text with the player. */
(function () {
  'use strict';
  const pre = document.querySelector('body > pre');
  const text = pre ? pre.textContent : (document.body ? document.body.innerText : '');
  if (!text || !BWW.looksLikeBww(text)) return;

  document.body.innerHTML = '';
  document.body.className = 'bww-takeover';

  const bar = document.createElement('header');
  bar.className = 'bar';
  const name = decodeURIComponent(location.pathname.split('/').pop());
  bar.innerHTML = '<strong class="brand">Bagpipe Player</strong><span class="filename"></span><span class="spacer"></span><button class="btn" data-raw>Show raw text</button>';
  bar.querySelector('.filename').textContent = name;
  document.body.appendChild(bar);

  const main = document.createElement('main');
  const holder = document.createElement('section');
  holder.id = 'player';
  const raw = document.createElement('pre');
  raw.textContent = text;
  raw.hidden = true;
  raw.style.cssText = 'background:#fff;padding:14px;border-radius:8px;overflow:auto;font-size:12px';
  main.append(holder, raw);
  document.body.appendChild(main);

  const w = BWW.createWidget(holder, text);
  document.title = (w.tune.title || name) + ' · Bagpipe Player';
  bar.querySelector('[data-raw]').addEventListener('click', e => {
    raw.hidden = !raw.hidden;
    e.target.textContent = raw.hidden ? 'Show raw text' : 'Hide raw text';
  });
})();
