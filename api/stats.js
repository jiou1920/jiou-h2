// Statistiques privées pour jiou.ch/gestion
// Variables à définir dans Vercel (Settings > Environment Variables) :
//   GESTION_PASSWORD  : mot de passe de la page /gestion
//   VERCEL_TOKEN      : jeton d'accès Vercel (Account Settings > Tokens)
//   VERCEL_PROJECT_ID : identifiant du projet (Project Settings > General)
//   VERCEL_TEAM_SLUG  : facultatif, "arthur-investment" par défaut
const crypto = require('crypto');

function same(a, b) {
  const ha = crypto.createHash('sha256').update(String(a)).digest();
  const hb = crypto.createHash('sha256').update(String(b)).digest();
  return crypto.timingSafeEqual(ha, hb);
}

module.exports = async (req, res) => {
  res.setHeader('Cache-Control', 'no-store');
  const pw = process.env.GESTION_PASSWORD;
  if (!pw) return res.status(500).json({ error: 'Le mot de passe GESTION_PASSWORD n\'est pas configuré dans Vercel.' });
  if (!same(req.headers['x-gestion-password'] || '', pw)) {
    await new Promise(r => setTimeout(r, 800));
    return res.status(401).json({ error: 'Mot de passe incorrect.' });
  }
  const token = process.env.VERCEL_TOKEN, projectId = process.env.VERCEL_PROJECT_ID;
  if (!token || !projectId) return res.status(500).json({ error: 'VERCEL_TOKEN ou VERCEL_PROJECT_ID manquant dans Vercel.' });
  const slug = process.env.VERCEL_TEAM_SLUG || 'arthur-investment';

  const days = Math.min(Math.max(parseInt((req.query && req.query.days) || '30', 10) || 30, 1), 365);
  const until = new Date();
  const since = new Date(until.getTime() - (days - 1) * 86400000);
  const d = x => x.toISOString().slice(0, 10);

  async function q(params, dataset) {
    const u = new URL('https://api.vercel.com/v1/query/web-analytics/' + (dataset || 'visits') + '/aggregate');
    const untilQ = new Date(until.getTime() + 86400000);
    const all = Object.assign({ slug, projectId, since: d(since), until: d(untilQ) }, params);
    for (const k in all) u.searchParams.set(k, all[k]);
    const r = await fetch(u, { headers: { Authorization: 'Bearer ' + token } });
    const body = await r.json().catch(() => ({}));
    if (!r.ok) throw new Error((body.error && body.error.message) || ('Erreur Vercel ' + r.status));
    return body.data || [];
  }

  try {
    const [byDay, byCountry] = await Promise.all([
      q({ by: 'day' }),
      q({ by: 'country', limit: '30' })
    ]);
    // Temps et profondeur de lecture (événements personnalisés, plan Pro)
    let reading = null, readingError = null;
    try {
      const [temps, lecture] = await Promise.all([
        q({ by: 'eventData/palier', filter: "eventName eq 'temps'" }, 'events'),
        q({ by: 'eventData/section', filter: "eventName eq 'lecture'" }, 'events')
      ]);
      reading = { temps, lecture };
    } catch (e) { readingError = e.message; }
    res.status(200).json({ since: d(since), until: d(until), days: byDay, countries: byCountry, reading, readingError });
  } catch (e) {
    res.status(502).json({ error: e.message });
  }
};
