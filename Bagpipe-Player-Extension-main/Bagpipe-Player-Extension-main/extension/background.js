/* Opens the viewer from the toolbar button, link buttons and the right-click menu. */
const viewerUrl = src => chrome.runtime.getURL('viewer.html' + (src ? '?src=' + encodeURIComponent(src) : ''));

chrome.action.onClicked.addListener(() => chrome.tabs.create({ url: viewerUrl() }));

chrome.runtime.onInstalled.addListener(() => {
  chrome.contextMenus.create({
    id: 'open-bww',
    title: 'Play in Bagpipe Player',
    contexts: ['link'],
    targetUrlPatterns: ['bww', 'bmw', 'BWW', 'BMW'].flatMap(x => ['*://*/*.' + x, '*://*/*.' + x + '?*']),
  });
});

chrome.contextMenus.onClicked.addListener((info, tab) => {
  if (info.menuItemId === 'open-bww' && info.linkUrl) {
    chrome.tabs.create({ url: viewerUrl(info.linkUrl), index: tab ? tab.index + 1 : undefined });
  }
});

chrome.runtime.onMessage.addListener((msg, sender) => {
  if (msg && msg.type === 'open-url' && /^(https?|file):/i.test(msg.url)) {
    chrome.tabs.create({ url: viewerUrl(msg.url), index: sender.tab ? sender.tab.index + 1 : undefined });
  }
});
