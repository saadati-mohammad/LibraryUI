// Public, minimal deployment metadata. The credential never reaches the browser.
// Vercel injects the deployment ID and commit SHA into each function's environment.
module.exports = async function handler(req, res) {
  res.setHeader('Cache-Control', 'public, max-age=0, s-maxage=300, stale-while-revalidate=60');
  if (req.method !== 'GET' && req.method !== 'HEAD') {
    res.setHeader('Allow', 'GET, HEAD');
    return res.status(405).end();
  }
  const sha = process.env.VERCEL_GIT_COMMIT_SHA || '';
  const version = /^[a-f0-9]{7,64}$/i.test(sha) ? sha.slice(0, 8) : null;
  const result = { version, readyAt: null };
  const id = process.env.VERCEL_DEPLOYMENT_ID || '';
  const token = process.env.DEPLOYMENT_INFO_TOKEN;
  const teamId = process.env.DEPLOYMENT_INFO_TEAM_ID;
  if (token && /^dpl_[a-zA-Z0-9]+$/.test(id)) {
    try {
      const url = new URL(`https://api.vercel.com/v13/deployments/${id}`);
      if (teamId && /^team_[a-zA-Z0-9]+$/.test(teamId)) url.searchParams.set('teamId', teamId);
      const response = await fetch(url, {
        headers: { Authorization: `Bearer ${token}` },
        signal: AbortSignal.timeout(3000),
      });
      if (response.ok) {
        const deployment = await response.json();
        // READY is not necessarily PROMOTED. This is the ready time of the deployment
        // actually serving this function, not a claim about production promotion.
        if (deployment.id === id && deployment.readyState === 'READY' &&
            Number.isFinite(deployment.ready) && deployment.ready > 0) {
          result.readyAt = new Date(deployment.ready).toISOString();
        }
      }
    } catch { /* An unavailable metadata service must not break the UI. */ }
  }
  return res.status(200).json(result);
};
