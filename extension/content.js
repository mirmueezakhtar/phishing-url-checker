// Shows a warning bar on risky pages. The page can't style or remove it easily
// because it lives in a closed shadow root.
(() => {
  if (window.top !== window) return;
  const key = 'puc-dismissed:' + location.hostname;
  if (sessionStorage.getItem(key)) return;

  chrome.runtime.sendMessage({ type: 'check', url: location.href }, (r) => {
    if (chrome.runtime.lastError || !r || r.level !== 'danger') return;
    const show = () => {
      const host = document.createElement('div');
      const root = host.attachShadow({ mode: 'closed' });
      const reasons = r.reasons.slice(0, 3).map((x) => `<li>${x.text.replace(/[<>&]/g, '')}</li>`).join('');
      root.innerHTML = `
        <style>
          .bar { position: fixed; inset: 0 0 auto 0; z-index: 2147483647; background: #b71c1c; color: #fff;
                 font: 15px/1.4 system-ui, sans-serif; padding: 14px 18px; box-shadow: 0 2px 12px rgba(0,0,0,.35); }
          h1 { font-size: 17px; margin: 0 0 6px; }
          ul { margin: 4px 0 10px 18px; padding: 0; }
          button { font: inherit; border: 0; border-radius: 6px; padding: 7px 14px; margin-right: 8px; cursor: pointer; }
          .back { background: #fff; color: #b71c1c; font-weight: 700; }
          .stay { background: transparent; color: #fff; border: 1px solid rgba(255,255,255,.6); }
        </style>
        <div class="bar" role="alert">
          <h1>This site may be a phishing page (risk ${r.score}/100)</h1>
          <div>You are on <b>${r.shown || r.host}</b>.</div>
          <ul>${reasons}</ul>
          <button class="back">Get me out of here</button>
          <button class="stay">I know this site, hide the warning</button>
        </div>`;
      root.querySelector('.back').onclick = () => { history.length > 1 ? history.back() : (location.href = 'about:blank'); };
      root.querySelector('.stay').onclick = () => { sessionStorage.setItem(key, '1'); host.remove(); };
      document.documentElement.appendChild(host);
    };
    if (document.documentElement) show(); else document.addEventListener('DOMContentLoaded', show);
  });
})();
