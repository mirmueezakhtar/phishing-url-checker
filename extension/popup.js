import { scoreUrl } from './score.js';

const $ = (s) => document.querySelector(s);
const send = (msg) => new Promise((res) => chrome.runtime.sendMessage(msg, res));
const LABEL = { danger: 'Likely phishing', warning: 'Be careful', safe: 'Looks fine', unknown: 'Not a web page' };

async function render() {
  const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
  const { allowlist } = await send({ type: 'list' });
  const r = tab?.url ? scoreUrl(tab.url, { allowlist }) : { level: 'unknown', score: 0, reasons: [] };
  document.body.dataset.level = r.level;
  $('#verdict').textContent = LABEL[r.level] || r.level;
  $('#host').textContent = r.shown || r.host || '';
  $('#fill').style.width = `${Math.max(3, r.score)}%`;
  $('#reasons').innerHTML = '';
  for (const x of r.reasons) {
    const li = document.createElement('li');
    li.textContent = x.text;
    $('#reasons').append(li);
  }
  const trust = $('#trust');
  trust.hidden = !(r.level === 'danger' || r.level === 'warning');
  trust.onclick = async () => { await send({ type: 'trust', host: r.host }); render(); };
  $('#allow').innerHTML = allowlist.length ? '' : '<li class="muted">None yet</li>';
  for (const d of allowlist) {
    const li = document.createElement('li');
    li.textContent = d + ' ';
    const b = document.createElement('button');
    b.textContent = 'remove';
    b.className = 'link';
    b.onclick = async () => { await send({ type: 'untrust', domain: d }); render(); };
    li.append(b);
    $('#allow').append(li);
  }
}

render();
