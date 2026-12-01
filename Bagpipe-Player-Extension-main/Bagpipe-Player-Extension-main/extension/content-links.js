/* Adds a small play button next to links to .bww/.bmw files on any page. */
(function () {
  'use strict';
  const RE = /\.(bww|bmw)(?:[?#].*)?$/i;
  const MARK = 'data-bww-player';

  function decorate(root) {
    const links = (root.querySelectorAll ? root : document).querySelectorAll('a[href]:not([' + MARK + '])');
    for (const a of links) {
      a.setAttribute(MARK, '');
      let url;
      try { url = new URL(a.getAttribute('href'), location.href); } catch (e) { continue; }
      if (!RE.test(url.pathname)) continue;
      const b = document.createElement('button');
      b.type = 'button';
      b.textContent = '▶';
      b.title = 'Play in Bagpipe Player';
      b.style.cssText = 'all:initial;display:inline-block;margin-left:4px;padding:0 6px;font:11px/18px system-ui,sans-serif;color:#fff;background:#1f4e79;border-radius:9px;cursor:pointer;vertical-align:middle';
      b.addEventListener('click', e => {
        e.preventDefault(); e.stopPropagation();
        chrome.runtime.sendMessage({ type: 'open-url', url: url.href });
      });
      a.insertAdjacentElement('afterend', b);
    }
  }

  decorate(document);
  let pending = false;
  new MutationObserver(() => {
    if (pending) return;
    pending = true;
    setTimeout(() => { pending = false; decorate(document); }, 500);
  }).observe(document.documentElement, { childList: true, subtree: true });
})();
