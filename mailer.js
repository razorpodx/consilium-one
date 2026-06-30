const { Resend } = require('resend');

const resend = new Resend(process.env.RESEND_API_KEY);

const LEAD_EMAILS = (process.env.LEAD_RECEIVING_EMAIL || '')
  .split(',')
  .map(e => e.trim())
  .filter(Boolean);

function row(label, value) {
  if (!value) return '';
  const display = Array.isArray(value) ? value.join(', ') : value;
  return `
    <tr>
      <td style="padding:8px 12px;font-weight:600;color:#1A2742;background:#F5EBD9;white-space:nowrap;border-bottom:1px solid #E8E4D9;font-size:13px;">${label}</td>
      <td style="padding:8px 12px;color:#333;border-bottom:1px solid #E8E4D9;font-size:13px;">${display}</td>
    </tr>`;
}

function emailWrapper(title, subtitle, tableRows) {
  return `<!DOCTYPE html>
<html>
<head><meta charset="UTF-8"></head>
<body style="margin:0;padding:0;background:#EFE7D7;font-family:'Inter',Arial,sans-serif;">
<div style="max-width:640px;margin:32px auto;background:#F5EBD9;border-top:3px solid #C9A84C;">
  <div style="padding:28px 32px 20px;">
    <p style="font-size:11px;letter-spacing:2px;text-transform:uppercase;color:#C9A84C;margin:0 0 6px;">ConsiliumOne</p>
    <h1 style="font-family:Georgia,serif;font-size:24px;font-weight:500;color:#1A2742;margin:0 0 4px;">${title}</h1>
    <p style="font-size:13px;color:#888;margin:0 0 24px;">${subtitle}</p>
    <table style="width:100%;border-collapse:collapse;border:1px solid #E8E4D9;">
      ${tableRows}
    </table>
  </div>
  <div style="padding:16px 32px;border-top:1px solid #E8E4D9;font-size:11px;color:#aaa;">
    This is an automated lead notification from ConsiliumOne.
  </div>
</div>
</body>
</html>`;
}

async function sendBusinessLeadEmail(data) {
  const tableRows = [
    row('Company', data.company_name),
    row('Website', data.website),
    row('Contact Name', data.full_name),
    row('Role', data.role),
    row('Email', data.email),
    row('Phone', data.phone),
    row('Stage', data.stage),
    row('Sector', data.sector),
    row('Challenge', data.challenge_summary),
    row('Expert Type Needed', data.expert_type),
    row('Urgency', data.urgency),
  ].join('');

  const html = emailWrapper(
    'New Business Lead',
    `Submitted via the Company Quick form`,
    tableRows
  );

  await resend.emails.send({
    from: 'ConsiliumOne <leads@consilium-one.com>',
    to: LEAD_EMAILS,
    subject: `New Business Lead — ${data.company_name || 'Unknown Company'}`,
    html,
  });
}

async function sendExpertLeadEmail(data) {
  const tableRows = [
    row('Full Name', data.full_name),
    row('Email', data.email),
    row('Phone', data.phone),
    row('LinkedIn', data.linkedin),
    row('City', data.city),
    row('Headline', data.headline),
    row('Primary Domain', data.primary_domain),
    row('Brief Note', data.brief_note),
  ].join('');

  const html = emailWrapper(
    'New Expert Application',
    `Submitted via the Expert Quick form`,
    tableRows
  );

  await resend.emails.send({
    from: 'ConsiliumOne <leads@consilium-one.com>',
    to: LEAD_EMAILS,
    subject: `New Expert Application — ${data.full_name || 'Unknown Applicant'}`,
    html,
  });
}

module.exports = { sendBusinessLeadEmail, sendExpertLeadEmail };
