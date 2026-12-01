/* Viewer page: open, paste, drop or fetch a .bww/.bmw file and play it. */
(function () {
  'use strict';
  const $ = id => document.getElementById(id);
  const isExtension = typeof chrome !== 'undefined' && chrome.runtime && chrome.runtime.id;

  let widget = null;
  let currentText = '';

  function show(text, name) {
    $('error').hidden = true;
    if (!BWW.looksLikeBww(text)) {
      $('error').textContent = 'This does not look like a Bagpipe Music Writer file. Showing what could be read.';
      $('error').hidden = false;
    }
    currentText = text;
    $('source').value = text;
    $('empty').hidden = true;
    $('filename').textContent = name || '';
    if (widget) widget.destroy();
    widget = BWW.createWidget($('player'), text);
    document.title = (widget.tune.title || name || 'Tune') + ' · Bagpipe Player';
  }

  function fail(msg) {
    $('error').textContent = msg;
    $('error').hidden = false;
  }

  async function openFile(file) {
    const buf = await file.arrayBuffer();
    show(BWW.decode(buf), file.name);
  }

  async function openUrl(url) {
    $('filename').textContent = 'Loading ' + url;
    try {
      const res = await fetch(url);
      if (!res.ok) throw new Error(res.status + ' ' + res.statusText);
      show(BWW.decode(await res.arrayBuffer()), decodeURIComponent(url.split('/').pop().split('?')[0]));
    } catch (e) {
      $('filename').textContent = '';
      fail('Could not load ' + url + ' (' + e.message + ')');
    }
  }

  async function loadSample() {
    const inline = document.getElementById('sample-bww');
    if (inline) return show(inline.textContent.trim(), 'kessler-crossing.bww');
    openUrl('kessler-crossing.bww');
  }

  // open file / paste / sample
  $('file').addEventListener('change', e => { if (e.target.files[0]) openFile(e.target.files[0]); });
  $('render').addEventListener('click', () => { if ($('paste').value.trim()) show($('paste').value, 'Pasted tune'); });
  $('sample').addEventListener('click', loadSample);

  // live source editing, like the abcjs editor
  $('edit').addEventListener('click', () => {
    const ed = $('editor');
    ed.hidden = !ed.hidden;
    $('edit').textContent = ed.hidden ? 'Edit source' : 'Hide source';
    if (!ed.hidden && !currentText) $('source').value = $('paste').value;
  });
  // Redraw after typing stops. While a tune is playing, wait for it to finish
  // so the edit is not lost and playback is not cut off.
  let timer = null;
  const redrawSource = () => {
    clearTimeout(timer);
    if (widget && widget.player.playing) { timer = setTimeout(redrawSource, 500); return; }
    show($('source').value, $('filename').textContent);
  };
  $('source').addEventListener('input', () => {
    clearTimeout(timer);
    timer = setTimeout(redrawSource, 400);
  });

  // drag and drop anywhere
  let depth = 0;
  window.addEventListener('dragenter', e => { e.preventDefault(); depth++; $('drop').hidden = false; });
  window.addEventListener('dragleave', () => { if (--depth <= 0) { depth = 0; $('drop').hidden = true; } });
  window.addEventListener('dragover', e => e.preventDefault());
  window.addEventListener('drop', e => {
    e.preventDefault(); depth = 0; $('drop').hidden = true;
    const f = e.dataTransfer.files[0];
    if (f) openFile(f);
    else {
      const t = e.dataTransfer.getData('text/plain');
      if (/^https?:\/\//.test(t)) openUrl(t.trim()); else if (t) show(t, 'Dropped text');
    }
  });

  // space bar toggles playback
  window.addEventListener('keydown', e => {
    if (e.code !== 'Space' || /TEXTAREA|INPUT|SELECT|BUTTON/.test(document.activeElement.tagName) || !widget) return;
    e.preventDefault();
    document.querySelector('[data-act=play]').click();
  });

  // ?src=<url> opens a remote file (the extension has permission to fetch it)
  const params = new URLSearchParams(location.search);
  if (params.get('src')) openUrl(params.get('src'));
  else if (!isExtension && document.getElementById('sample-bww')) loadSample();
})();
