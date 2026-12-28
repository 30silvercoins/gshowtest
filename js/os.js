// Project showcase laid over the 3D laptop screen.
export function makeOS({ user, repos, close }) {
  const E = s => String(s ?? '').replace(/[&<>"']/g, c => '&#' + c.charCodeAt(0) + ';');
  const url = u => /^https?:/i.test(u) ? u : 'https://' + u, link = (h, t) => `<a href="${E(h)}" target="_blank" rel="noopener">${t}</a>`;
  const el = document.createElement('section'); el.id = 'os'; el.hidden = true; el.setAttribute('aria-label', 'Projects');
  el.innerHTML = '<header><em>✦ DANIEL INC.</em><button data-home>Library</button><b></b><button data-max aria-label="Full screen">□</button><button data-x>✕ Desk</button></header><main></main><footer></footer>';
  document.body.append(el);
  const main = el.querySelector('main'), title = el.querySelector('header b'); let cur = null, seq = 0;
  const reset = t => { seq++; title.textContent = t; main.scrollTop = 0; };
  const hsh = s => Math.abs([...s].reduce((a, c) => (a * 31 + c.charCodeAt(0)) | 0, 7)), hue = n => [352, 150, 218, 278, 28][(hsh(n) % 360) % 5];
  const sigil = n => { let h = hsh(n) >>> 0, out = ''; for (let y = 0; y < 7; y++) for (let x = 0; x < 4; x++) { h = (Math.imul(h, 1103515245) + 12345) >>> 0; if ((h >>> 16) & 1) out += `M${x} ${y}h1v1h-1z` + (x < 3 ? `M${6 - x} ${y}h1v1h-1z` : ''); } return `<svg viewBox="0 0 7 7" shape-rendering="crispEdges" aria-hidden="true"><path d="${out}"/></svg>`; };
  const meta = r => [r.l, `★ ${r.st}`, `⑂ ${r.f}`, r.ar && 'archived'].filter(Boolean).map(v => `<span>${E(v)}</span>`).join('');
  const cards = l => l.map(r => `<button class="card" data-r="${r.id}" style="--h:${hue(r.n)}"><span class="art">${sigil(r.n)}${r.h ? '<i>WEBSITE</i>' : ''}</span><b>${E(r.n)}</b><span class="d">${E(r.d || 'No description')}</span><small class="chips">${meta(r)}</small></button>`).join('') || '<p>No matching projects.</p>';
  function home() { cur = null; reset(''); el.querySelector('footer').textContent = repos().length ? `▸ ${repos().length} projects · from GitHub` : '▸ waiting for GitHub…'; main.innerHTML = `<h2>Project Library</h2><input type="search" placeholder="Search the library…" aria-label="Search projects"><div class="grid">${cards(repos())}</div>`; }
  async function readme(r) {
    const res = await fetch(`https://api.github.com/repos/${user}/${encodeURIComponent(r.n)}/readme`, { headers: { Accept: 'application/vnd.github.html' } });
    if (!res.ok) return `<p>${res.status === 404 ? 'This repository has no README.' : 'GitHub is rate limiting requests. Open the README on GitHub instead.'}</p>`;
    const d = new DOMParser().parseFromString(await res.text(), 'text/html');
    d.querySelectorAll('img[src]').forEach(i => { try { i.src = new URL(i.getAttribute('src'), `https://raw.githubusercontent.com/${user}/${r.n}/HEAD/`).href; } catch {} });
    d.querySelectorAll('a[href]').forEach(a => { const h = a.getAttribute('href'); if (h && h[0] !== '#') { a.href = new URL(h, `${r.u}/blob/HEAD/`).href; a.target = '_blank'; a.rel = 'noopener'; } });
    return d.body.innerHTML;
  }
  const docs = new Map();
  async function project(r) {
    cur = r; reset(r.n); const s = seq, k = r.n + r.p;
    main.innerHTML = `<h2>${E(r.n)}</h2><p>${E(r.d || 'No description')}</p><p class="chips">${meta(r)}<span>updated ${new Date(r.p).toLocaleDateString()}</span></p><p>${(r.tp || []).map(t => `<mark>${E(t)}</mark>`).join(' ')}</p><p>${link(r.u, 'Open on GitHub')} <span class="dep"></span></p><article><p class="load">Opening the tome</p></article>`;
    let html = docs.get(k); if (!html) { html = await readme(r).catch(() => '<p>Could not load the README. Check your connection.</p>'); if (!html.includes('rate limiting')) docs.set(k, html); }
    if (s !== seq) return; const a = main.querySelector('article'); a.innerHTML = html;
    const found = !r.h && [...a.querySelectorAll('a[href^=http]')].find(x => /\.(vercel\.app|netlify\.app|github\.io|pages\.dev)$/.test(x.hostname) || /live (demo|site)/i.test(x.textContent));
    r.site = r.h ? url(r.h) : found && found.href; if (!r.site) return;
    const dep = main.querySelector('.dep'); dep.innerHTML = `${link(r.site, 'Open website')} <button data-run>Run it here</button> <small>Checking…</small>`;
    r.status = r.h ? await fetch('/api/embed?repo=' + encodeURIComponent(r.n)).then(x => x.ok ? x.json() : null).catch(() => null) : null;
    if (s === seq) dep.querySelector('small').textContent = !r.h ? 'Link from the README, unverified' : !r.status ? 'Status unverified' : r.status.up ? 'Live' : 'Not responding';
  }
  function run(r) {
    reset(r.n); const s = r.status, back = `<p><button data-r="${r.id}">Back to details</button> ${link(r.site, 'Open in new tab')}</p>`;
    main.innerHTML = back + (new URL(r.site, location.href).host === location.host ? '<p>This is the site you are already on.</p>' : s && !(s.up && s.frame) ? `<p>${s.up ? 'This website does not allow itself to be embedded.' : 'This website did not respond successfully.'}</p>` : `${s ? '' : '<p>Embedding could not be checked. A blank frame means the site blocks it.</p>'}<iframe title="${E(r.n)}" src="${E(r.site)}" sandbox="allow-scripts allow-same-origin allow-forms allow-popups"></iframe>`);
  }
  el.addEventListener('input', e => { const q = e.target.value.toLowerCase(); main.querySelector('.grid').innerHTML = cards(repos().filter(r => `${r.n} ${r.d} ${r.l} ${(r.tp || []).join(' ')}`.toLowerCase().includes(q))); });
  el.addEventListener('error', e => { if (e.target.matches('.card img')) e.target.style.visibility = 'hidden'; }, true);
  el.addEventListener('click', e => {
    const b = e.target.closest('button'); if (!b) return; const d = b.dataset;
    if ('x' in d) close(); else if ('home' in d) home(); else if ('max' in d) el.classList.toggle('max'); else if ('run' in d) run(cur);
    else if (d.r) { const r = repos().find(x => String(x.id) === d.r); if (r) project(r); }
  });
  return {
    get on() { return !el.hidden; },
    show() { document.body.classList.add('osopen'); el.hidden = false; home(); },
    open(r) { this.show(); project(r); },
    hide() { document.body.classList.remove('osopen'); el.hidden = true; el.classList.remove('max'); main.innerHTML = ''; seq++; },
    place(x, y, w, h) { const full = innerWidth < 700 || el.classList.contains('max'); Object.assign(el.style, full ? { left: 0, top: 0, width: '100%', height: '100%', fontSize: '14px' } : { left: x + 'px', top: y + 'px', width: w + 'px', height: h + 'px', fontSize: Math.max(11, Math.min(16, w / 62)) + 'px' }); }
  };
}
