// Vercel serverless function: Stripe Checkout with edition cap, tax, shipping.
// Env vars: STRIPE_SECRET_KEY, PRICE_USD, SHIPPING_USD, ALLOWED_COUNTRIES ("US,CA,GB"), EDITION_SIZE (default 500).
// Also in Stripe dashboard: turn on Stripe Tax, and "Email customers about successful payments" (order receipts).
// Note: the edition cap is read from Stripe search, which can lag by up to a minute. For a high-traffic drop, Shopify is safer.
const Stripe = require('stripe');
module.exports = async (req, res) => {
  if (req.method !== 'POST') return res.status(405).json({ error: 'method' });
  const key = process.env.STRIPE_SECRET_KEY;
  if (!key) return res.status(500).json({ error: 'not configured' });
  const { size } = req.body || {};
  if (!['XS', 'S', 'M', 'L', 'XL', 'XXL'].includes(size)) return res.status(400).json({ error: 'size' });
  const q = 1; // one per order keeps the edition count exact
  const stripe = new Stripe(key);
  const origin = `https://${req.headers.host}`;
  try {
    const paid = await stripe.paymentIntents.search({ query: "metadata['edition']:'archive-001' AND status:'succeeded'", limit: 100 }).autoPagingToArray({ limit: 2000 });
    if (paid.length + q > Number(process.env.EDITION_SIZE || 500)) return res.status(409).json({ error: 'sold_out' });
    const s = await stripe.checkout.sessions.create({
      mode: 'payment',
      line_items: [{ quantity: q, price_data: { currency: 'usd', unit_amount: Math.round(Number(process.env.PRICE_USD || 111) * 100), product_data: { name: `The Outlier - Archive 001 (${size})` } } }],
      automatic_tax: { enabled: true },
      shipping_address_collection: { allowed_countries: (process.env.ALLOWED_COUNTRIES || 'US').split(',') },
      shipping_options: [{ shipping_rate_data: { type: 'fixed_amount', display_name: 'Standard shipping', fixed_amount: { amount: Math.round(Number(process.env.SHIPPING_USD || 0) * 100), currency: 'usd' } } }],
      payment_intent_data: { metadata: { edition: 'archive-001', size } },
      success_url: `${origin}/thank-you`,
      cancel_url: `${origin}/outlier`,
    });
    res.json({ url: s.url });
  } catch (e) { res.status(500).json({ error: 'stripe' }); }
};
