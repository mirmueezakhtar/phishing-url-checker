import { scoreUrl, splitHost } from './score.js';

const BADGE = { danger: ['!', '#c62828'], warning: ['?', '#ef6c00'], safe: ['', '#2e7d32'] };

async function allowlist() {
  const { allowlist: list = [] } = await chrome.storage.sync.get('allowlist');
  return list;
}

async function check(url) {
  return scoreUrl(url, { allowlist: await allowlist() });
}

chrome.runtime.onMessage.addListener((msg, sender, reply) => {
  (async () => {
    if (msg.type === 'check') {
      const result = await check(msg.url);
      if (sender.tab?.id != null) {
        const [text, color] = BADGE[result.level] || BADGE.safe;
        chrome.action.setBadgeText({ tabId: sender.tab.id, text });
        chrome.action.setBadgeBackgroundColor({ tabId: sender.tab.id, color });
      }
      reply(result);
    } else if (msg.type === 'trust') {
      const list = await allowlist();
      const domain = splitHost(msg.host).registrable;
      if (!list.includes(domain)) list.push(domain);
      await chrome.storage.sync.set({ allowlist: list });
      reply({ ok: true, domain });
    } else if (msg.type === 'untrust') {
      const list = (await allowlist()).filter((d) => d !== msg.domain);
      await chrome.storage.sync.set({ allowlist: list });
      reply({ ok: true });
    } else if (msg.type === 'list') {
      reply({ allowlist: await allowlist() });
    }
  })();
  return true; // keep the channel open for the async reply
});
