// Vercel serverless proxy: fetches your GitHub data with a token (optional) and caches it for 60 seconds,
// so visitors share one upstream request instead of each using GitHub's 60-per-hour anonymous limit.
const USER = 'danieltheparasite';
module.exports = async (req, res) => {
  const p = String(req.query.path || '');
  if (p.includes('..') || (p !== `/users/${USER}` && !p.startsWith(`/users/${USER}/`))) return res.status(400).json({ error: 'bad path' });
  const r = await fetch('https://api.github.com' + p, { headers: { Accept: 'application/vnd.github+json', 'User-Agent': 'daniel-inc-site', ...(process.env.GITHUB_TOKEN ? { Authorization: 'Bearer ' + process.env.GITHUB_TOKEN } : {}) } });
  if (r.ok) res.setHeader('Cache-Control', 's-maxage=60, stale-while-revalidate=300');
  res.setHeader('Content-Type', 'application/json');
  res.status(r.status).send(await r.text());
};
