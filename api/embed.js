// Reports whether a repo's GitHub "Website" allows framing. Takes a repo name only, never a URL.
const USER = 'danieltheparasite';
module.exports = async (req, res) => {
  const n = String(req.query.repo || '');
  if (!/^[\w.-]+$/.test(n)) return res.status(400).json({});
  try {
    const repo = await (await fetch(`https://api.github.com/repos/${USER}/${n}`, { headers: { 'User-Agent': 'daniel-inc-site', ...(process.env.GITHUB_TOKEN ? { Authorization: 'Bearer ' + process.env.GITHUB_TOKEN } : {}) } })).json();
    if (repo.private || !repo.homepage) return res.status(404).json({});
    const r = await fetch(/^https?:/.test(repo.homepage) ? repo.homepage : 'https://' + repo.homepage, { signal: AbortSignal.timeout(6000) });
    const xfo = r.headers.get('x-frame-options'), fa = /frame-ancestors([^;,]*)/i.exec(r.headers.get('content-security-policy') || '');
    res.setHeader('Cache-Control', 's-maxage=300');
    res.json({ up: r.ok, frame: fa ? /(^|\s)(\*|https:)(\s|$)/.test(fa[1]) : !xfo });
  } catch { res.status(502).json({}); }
};
