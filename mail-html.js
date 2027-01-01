// One look for every marketing e-mail. The same code is in the edge function "mail": change both together.
export function mailHtml(c, o) {
  const esc = (s) => String(s ?? '').replace(/[&<>"]/g, (x) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[x]);
  const rtl = c.lang !== 'en', dir = rtl ? 'rtl' : 'ltr', al = rtl ? 'right' : 'left', font = 'Tahoma,Arial,sans-serif';
  const text = (s) => esc(s).replace(/\{\s*(name|الاسم)\s*\}/g, o.name).replace(/\n/g, '<br>');
  const img = c.image ? `<img src="${esc(c.image)}" alt="" width="560" style="display:block;width:100%;height:auto;border:0;border-radius:8px">` : '';
  return `<!DOCTYPE html><html lang="${rtl ? 'ar' : 'en'}" dir="${dir}"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>${esc(c.subject)}</title></head>
<body style="margin:0;padding:0;background:#f3f4f7"><div style="display:none;max-height:0;overflow:hidden">${text(c.preheader || '')}</div>
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:#f3f4f7"><tr><td align="center" style="padding:24px 12px">
<table role="presentation" width="600" cellpadding="0" cellspacing="0" dir="${dir}" style="width:100%;max-width:600px;background:#ffffff;border-radius:12px;font-family:${font};color:#16181d">
<tr><td style="padding:20px 20px 0;font-size:17px;font-weight:bold;text-align:${al}">${esc(o.brand)}</td></tr>
${img ? `<tr><td style="padding:16px 20px 0">${c.image_link ? `<a href="${esc(c.image_link)}">${img}</a>` : img}</td></tr>` : ''}
${c.heading ? `<tr><td style="padding:20px 20px 0;font-size:22px;line-height:1.5;font-weight:bold;text-align:${al}">${text(c.heading)}</td></tr>` : ''}
<tr><td style="padding:12px 20px 4px;font-size:16px;line-height:1.8;text-align:${al}">${text(c.body || '')}</td></tr>
${c.button ? `<tr><td align="${al}" style="padding:16px 20px 8px"><a href="${esc(c.url)}" style="display:inline-block;background:#16181d;color:#ffffff;text-decoration:none;font-size:16px;font-weight:bold;padding:13px 26px;border-radius:8px">${esc(c.button)}</a></td></tr>` : ''}
<tr><td style="padding:24px 20px;font-size:12px;line-height:1.7;color:#6b7280;text-align:${al}">${rtl ? `وصلك الإيميل ده لأنك وافقت على رسايل ${esc(o.brand)}.` : `You get this e-mail because you agreed to messages from ${esc(o.brand)}.`}${o.address ? `<br>${esc(o.address)}` : ''}<br><a href="${o.unsub}" style="color:#6b7280">${rtl ? 'إلغاء الاشتراك' : 'Unsubscribe'}</a></td></tr>
</table></td></tr></table></body></html>`;
}
