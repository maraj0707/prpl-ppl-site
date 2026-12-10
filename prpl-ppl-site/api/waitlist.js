// Vercel serverless function: saves a waitlist signup to a Resend Audience and sends a confirmation email.
// Env vars (Vercel -> Project -> Settings -> Environment Variables):
//   RESEND_API_KEY      your Resend API key
//   RESEND_AUDIENCE_ID  the Audience that stores signups (Resend -> Audiences)
//   FROM_EMAIL          e.g. "PRPL PPL <hello@yourdomain.com>" (domain must be verified in Resend)
//   OWNER_EMAIL         optional: get a notification for each signup
const API = 'https://api.resend.com';
const call = (path, body) => fetch(API + path, {
  method: 'POST',
  headers: { Authorization: `Bearer ${process.env.RESEND_API_KEY}`, 'Content-Type': 'application/json' },
  body: JSON.stringify(body),
});
module.exports = async (req, res) => {
  if (req.method !== 'POST') return res.status(405).json({ error: 'method' });
  const { RESEND_API_KEY, RESEND_AUDIENCE_ID, FROM_EMAIL, OWNER_EMAIL } = process.env;
  if (!RESEND_API_KEY || !RESEND_AUDIENCE_ID || !FROM_EMAIL) return res.status(500).json({ error: 'not configured' });
  const b = req.body || {};
  const email = String(b.email || '').trim().toLowerCase();
  if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email) || email.length > 254) return res.status(400).json({ error: 'email' });
  const first = String(b.first_name || '').slice(0, 60);
  try {
    const c = await call(`/audiences/${RESEND_AUDIENCE_ID}/contacts`, { email, first_name: first, unsubscribed: false });
    if (!c.ok) return res.status(502).json({ error: 'save' });
    await call('/emails', {
      from: FROM_EMAIL, to: [email], subject: "Registry Access requested: PRPL PPL",
      html: `<div style="font-family:Arial,sans-serif;background:#05040c;color:#ecebf2;padding:32px"><p style="letter-spacing:.2em">✦ PRPL PPL</p><h2>The Signal received you.</h2><p>You have requested Registry Access. You will receive 24-hour priority access to Archive 001: The Outlier, before it opens to everyone.</p><p style="color:#9a9aa6">If this wasn't you, ignore this email.</p></div>`,
    });
    if (OWNER_EMAIL) await call('/emails', { from: FROM_EMAIL, to: [OWNER_EMAIL], subject: 'New Registry Access request', text: `${email} (${b.source || ''})` });
    res.json({ ok: true });
  } catch (e) { res.status(500).json({ error: 'server' }); }
};
