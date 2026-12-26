import dotenv from 'dotenv';

dotenv.config();

const BREVO_ENDPOINT = 'https://api.brevo.com/v3/smtp/email';

const parseSender = () => {
  const raw = (process.env.EMAIL_FROM || '').trim();
  const defaultName = (process.env.EMAIL_FROM_NAME || 'MindVault').trim();

  if (!raw) return null;

  const angleMatch = raw.match(/^(.+?)\s*<([^>]+)>$/);
  if (angleMatch) {
    return {
      name: angleMatch[1].replace(/^["']|["']$/g, '').trim() || defaultName,
      email: angleMatch[2].trim(),
    };
  }

  return { name: defaultName, email: raw };
};

export const isEmailConfigured = () =>
  Boolean(process.env.BREVO_API_KEY?.trim() && parseSender()?.email);

const escapeHtml = (value = '') =>
  String(value)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');

const renderEmailLayout = ({ heading, greeting, bodyHtml, ctaLabel, ctaUrl, footerNote }) => `<!doctype html>
<html lang="en">
  <body style="margin:0;padding:0;background:#f1f5f9;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,sans-serif;color:#0f172a;">
    <table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="padding:32px 16px;">
      <tr>
        <td align="center">
          <table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="max-width:520px;background:#ffffff;border-radius:16px;overflow:hidden;border:1px solid #e2e8f0;">
            <tr>
              <td style="padding:24px 28px;background:linear-gradient(135deg,#7c3aed,#2563eb);color:#ffffff;">
                <h1 style="margin:0;font-size:22px;font-weight:800;letter-spacing:-0.02em;">MindVault</h1>
              </td>
            </tr>
            <tr>
              <td style="padding:28px;">
                <h2 style="margin:0 0 12px;font-size:20px;color:#0f172a;">${escapeHtml(heading)}</h2>
                <p style="margin:0 0 16px;font-size:15px;line-height:1.6;color:#334155;">${escapeHtml(greeting)}</p>
                <div style="font-size:15px;line-height:1.6;color:#334155;">${bodyHtml}</div>
                ${
                  ctaLabel && ctaUrl
                    ? `<p style="margin:24px 0;">
                        <a href="${escapeHtml(ctaUrl)}" style="display:inline-block;padding:12px 24px;border-radius:10px;background:linear-gradient(135deg,#7c3aed,#2563eb);color:#ffffff;text-decoration:none;font-weight:600;font-size:14px;">${escapeHtml(ctaLabel)}</a>
                      </p>
                      <p style="margin:0 0 12px;font-size:12px;line-height:1.5;color:#64748b;word-break:break-all;">
                        Or paste this link into your browser:<br />
                        <a href="${escapeHtml(ctaUrl)}" style="color:#4f46e5;">${escapeHtml(ctaUrl)}</a>
                      </p>`
                    : ''
                }
                <p style="margin:20px 0 0;padding-top:16px;border-top:1px solid #e2e8f0;font-size:12px;line-height:1.5;color:#64748b;">
                  ${escapeHtml(footerNote || 'If you did not request this email, you can safely ignore it.')}
                </p>
              </td>
            </tr>
          </table>
        </td>
      </tr>
    </table>
  </body>
</html>`;

export const sendEmail = async ({ to, toName, subject, html, text }) => {
  const sender = parseSender();
  const apiKey = process.env.BREVO_API_KEY?.trim();

  if (!apiKey || !sender?.email) {
    if (process.env.NODE_ENV !== 'production') {
      console.warn(
        `[Email not configured] Skipping "${subject}" to ${to}. Set BREVO_API_KEY and EMAIL_FROM in backend/.env.`
      );
      if (text) console.log(`[Dev Email Preview]\n${text}\n`);
      return { skipped: true };
    }
    const error = new Error(
      'Email service is not configured. Set BREVO_API_KEY and EMAIL_FROM.'
    );
    error.statusCode = 503;
    throw error;
  }

  const response = await fetch(BREVO_ENDPOINT, {
    method: 'POST',
    headers: {
      accept: 'application/json',
      'content-type': 'application/json',
      'api-key': apiKey,
    },
    body: JSON.stringify({
      sender,
      to: [{ email: to, ...(toName ? { name: toName } : {}) }],
      subject,
      htmlContent: html,
      textContent: text,
    }),
  });

  if (!response.ok) {
    const errBody = await response.text().catch(() => '');
    console.error(`Brevo send failed (HTTP ${response.status}):`, errBody);
    const error = new Error('Failed to send email. Please try again later.');
    error.statusCode = 502;
    throw error;
  }

  return response.json().catch(() => ({ ok: true }));
};

export const sendVerificationEmail = ({ to, name, verifyUrl }) =>
  sendEmail({
    to,
    toName: name,
    subject: 'Verify your MindVault email address',
    html: renderEmailLayout({
      heading: 'Verify your email',
      greeting: `Hi ${name || 'there'},`,
      bodyHtml:
        '<p style="margin:0;">Thanks for creating a MindVault account! Click the button below to verify your email address and unlock sign-in. This link expires in <strong>24 hours</strong>.</p>',
      ctaLabel: 'Verify Email',
      ctaUrl: verifyUrl,
      footerNote: 'If you did not sign up for MindVault, you can safely ignore this email.',
    }),
    text: `Hi ${name || 'there'},\n\nVerify your MindVault email address (expires in 24 hours):\n${verifyUrl}\n\nIf you did not sign up for MindVault, ignore this email.`,
  });

export const sendPasswordResetEmail = ({ to, name, resetUrl }) =>
  sendEmail({
    to,
    toName: name,
    subject: 'Reset your MindVault password',
    html: renderEmailLayout({
      heading: 'Reset your password',
      greeting: `Hi ${name || 'there'},`,
      bodyHtml:
        '<p style="margin:0;">We received a request to reset your MindVault password. Click below to choose a new password. This link expires in <strong>30 minutes</strong> and can only be used once.</p>',
      ctaLabel: 'Reset Password',
      ctaUrl: resetUrl,
      footerNote: 'If you did not request a password reset, your account is still safe and you can ignore this email.',
    }),
    text: `Hi ${name || 'there'},\n\nReset your MindVault password (expires in 30 minutes):\n${resetUrl}\n\nIf you did not request this, ignore this email.`,
  });

export const sendPasswordChangedEmail = ({ to, name }) =>
  sendEmail({
    to,
    toName: name,
    subject: 'Your MindVault password was changed',
    html: renderEmailLayout({
      heading: 'Password updated',
      greeting: `Hi ${name || 'there'},`,
      bodyHtml:
        '<p style="margin:0;">Your MindVault password was just changed, and all other active sessions have been signed out for security.</p>',
      footerNote: 'If you did not make this change, please reset your password immediately.',
    }),
    text: `Hi ${name || 'there'},\n\nYour MindVault password was just changed, and all other active sessions were signed out.\n\nIf you did not make this change, reset your password immediately.`,
  });

export const sendDeletionScheduledEmail = ({ to, name, deleteAfter }) => {
  const dateLabel = new Date(deleteAfter).toLocaleDateString('en-US', {
    month: 'long',
    day: 'numeric',
    year: 'numeric',
  });
  return sendEmail({
    to,
    toName: name,
    subject: 'Your MindVault account is scheduled for deletion',
    html: renderEmailLayout({
      heading: 'Account deletion scheduled',
      greeting: `Hi ${name || 'there'},`,
      bodyHtml: `<p style="margin:0;">Your MindVault account and all notes, images, and search entries are scheduled for permanent deletion on <strong>${escapeHtml(dateLabel)}</strong> (5 days from now).</p><p style="margin:12px 0 0;">Changed your mind? Just sign back in before ${escapeHtml(dateLabel)} to cancel deletion automatically.</p>`,
      footerNote: 'If you did not request account deletion, sign in right away and change your password.',
    }),
    text: `Hi ${name || 'there'},\n\nYour MindVault account is scheduled for permanent deletion on ${dateLabel} (5 days from now). Sign back in before then to cancel automatically.`,
  });
};

export const sendDeletionCancelledEmail = ({ to, name }) =>
  sendEmail({
    to,
    toName: name,
    subject: 'MindVault account deletion cancelled',
    html: renderEmailLayout({
      heading: 'Welcome back!',
      greeting: `Hi ${name || 'there'},`,
      bodyHtml:
        '<p style="margin:0;">Your scheduled MindVault account deletion has been cancelled, and your vault remains active and intact.</p>',
      footerNote: 'You are receiving this confirmation because you signed back in during the 5-day grace period.',
    }),
    text: `Hi ${name || 'there'},\n\nYour scheduled MindVault account deletion has been cancelled and your account remains active.`,
  });
