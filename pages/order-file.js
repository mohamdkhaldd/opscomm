// Reads a Shopify "Export orders" CSV into the same shape as the Shopify order webhook.
export function parseCsv(text) {
  const rows = []; let row = [], cell = '', q = false;
  const s = text.replace(/^\uFEFF/, '');
  for (let i = 0; i < s.length; i++) {
    const c = s[i];
    if (q) { if (c !== '"') cell += c; else if (s[i + 1] === '"') { cell += '"'; i++; } else q = false; }
    else if (c === '"') q = true;
    else if (c === ',') { row.push(cell); cell = ''; }
    else if (c === '\n') { row.push(cell); rows.push(row); row = []; cell = ''; }
    else if (c !== '\r') cell += c;
  }
  if (cell || row.length) { row.push(cell); rows.push(row); }
  return rows;
}

export function ordersFromCsv(text) {
  const [head, ...rows] = parseCsv(text);
  const col = Object.fromEntries((head || []).map((h, i) => [h.trim(), i]));
  const missing = ['Name', 'Id', 'Total', 'Created at', 'Lineitem name'].filter((h) => !(h in col));
  if (missing.length) throw new Error('This is not a Shopify orders export. Missing columns: ' + missing.join(', '));
  const orders = new Map();
  for (const r of rows) {
    const v = (k) => (r[col[k]] ?? '').trim();
    const name = v('Name');
    if (!name) continue;
    let o = orders.get(name);
    if (!o) {
      const id = v('Id');
      // only the first row of an order carries the order fields
      if (!/^\d+$/.test(id)) continue;
      const phone = (k) => v(k).replace(/^'/, '') || null;
      const who = (v('Shipping Name') || v('Billing Name')).split(/\s+/);
      o = {
        id, name, created_at: v('Created at') || null, updated_at: v('Created at') || null,
        financial_status: v('Financial Status') || null,
        fulfillment_status: v('Fulfillment Status') === 'fulfilled' ? 'fulfilled' : null,
        cancelled_at: v('Cancelled at') || null,
        subtotal_price: v('Subtotal') || null, total_price: v('Total') || null, total_discounts: v('Discount Amount') || '0',
        total_shipping_price_set: { shop_money: { amount: v('Shipping') || '0' } },
        payment_gateway_names: v('Payment Method') ? [v('Payment Method')] : [],
        phone: phone('Phone'),
        customer: { first_name: who[0] || null, last_name: who.slice(1).join(' ') || null },
        shipping_address: {
          phone: phone('Shipping Phone') || phone('Billing Phone'), address1: v('Shipping Address1') || v('Shipping Street'),
          address2: v('Shipping Address2'), city: v('Shipping City'), province: v('Shipping Province Name') || v('Shipping Province') || null,
        },
        line_items: [],
      };
      orders.set(name, o);
    }
    if (v('Lineitem name')) o.line_items.push({ title: v('Lineitem name'), quantity: Number(v('Lineitem quantity')) || 1, price: v('Lineitem price') });
  }
  return [...orders.values()];
}
