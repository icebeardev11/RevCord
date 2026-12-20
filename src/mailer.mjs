import nodemailer from 'nodemailer';
import { getDb, addAuditLog } from './db.mjs';
import { esc, logError } from './security.mjs';

async function readSettingMap() {
  try {
    const db = await getDb();
    const rows = await db.all('SELECT key, value FROM app_settings');
    const out = {};
    for (const r of rows) out[r.key] = r.value;
    return out;
  } catch {
    return {};
  }
}

export async function saveEmailSettings(input) {
  const db = await getDb();
  const upsertSql = `INSERT INTO app_settings (key, value, updated_at) VALUES (?, ?, datetime('now'))
     ON CONFLICT(key) DO UPDATE SET value = excluded.value, updated_at = datetime('now')`;
  const existing = await readSettingMap();

  const pairs = {
    email_provider: String(input.email_provider || 'auto').trim(),
    smtp_host: String(input.smtp_host || '').trim(),
    smtp_port: String(Number(input.smtp_port) || 587),
    smtp_secure: input.smtp_secure ? '1' : '0',
    smtp_user: String(input.smtp_user || '').trim(),
    smtp_pass: input.smtp_pass ? String(input.smtp_pass).trim() : (existing.smtp_pass || ''),
    resend_api_key: input.resend_api_key ? String(input.resend_api_key).trim() : (existing.resend_api_key || ''),
    mailjet_public_key: String(input.mailjet_public_key || '').trim(),
    mailjet_private_key: input.mailjet_private_key ? String(input.mailjet_private_key).trim() : (existing.mailjet_private_key || ''),
    mail_from_email: String(input.mail_from_email || '').trim(),
    mail_from_name: String(input.mail_from_name || '').trim(),
  };

  for (const [k, v] of Object.entries(pairs)) {
    await db.run(upsertSql, k, v);
  }
}

export async function getEffectiveEmailConfig(cfg) {
  const s = await readSettingMap();
  const smtpHost = s.smtp_host || cfg.smtpHost || '';
  const smtpPort = Number(s.smtp_port || cfg.smtpPort || 587) || 587;
  const smtpSecure = s.smtp_secure !== undefined ? s.smtp_secure === '1' : Boolean(cfg.smtpSecure || smtpPort === 465);
  const smtpUser = s.smtp_user || cfg.smtpUser || '';
  const smtpPass = s.smtp_pass || cfg.smtpPass || '';
  const resendApiKey = s.resend_api_key || cfg.resendApiKey || '';
  const mailjetPublicKey = s.mailjet_public_key || cfg.mailjetPublicKey || '';
  const mailjetPrivateKey = s.mailjet_private_key || cfg.mailjetPrivateKey || '';
  const fromEmail = s.mail_from_email || (cfg.mailFromEmail && cfg.mailFromEmail !== 'noreply@revcord.local' ? cfg.mailFromEmail : '') || smtpUser || cfg.mailFromEmail || 'noreply@revcord.local';
  const fromName = s.mail_from_name || cfg.mailFromName || cfg.appName || 'RevCord';

  const preferred = s.email_provider || 'auto';
  const hasSmtp = Boolean(smtpHost && smtpUser && smtpPass);
  const hasResend = Boolean(resendApiKey);
  const hasMailjet = Boolean(mailjetPublicKey && mailjetPrivateKey);

  let activeProvider = 'none';
  if (preferred === 'smtp' && hasSmtp) activeProvider = 'smtp';
  else if (preferred === 'resend' && hasResend) activeProvider = 'resend';
  else if (preferred === 'mailjet' && hasMailjet) activeProvider = 'mailjet';
  else if (hasSmtp) activeProvider = 'smtp';
  else if (hasResend) activeProvider = 'resend';
  else if (hasMailjet) activeProvider = 'mailjet';

  return {
    preferred,
    activeProvider,
    smtpHost,
    smtpPort,
    smtpSecure,
    smtpUser,
    smtpPass,
    resendApiKey,
    mailjetPublicKey,
    mailjetPrivateKey,
    fromEmail,
    fromName,
    configured: activeProvider !== 'none',
  };
}

export async function getPublicEmailStatus(cfg) {
  const ec = await getEffectiveEmailConfig(cfg);
  return {
    configured: ec.configured,
    activeProvider: ec.activeProvider,
    preferred: ec.preferred,
    smtpHost: ec.smtpHost,
    smtpPort: ec.smtpPort,
    smtpSecure: ec.smtpSecure,
    smtpUser: ec.smtpUser,
    hasSmtpPass: Boolean(ec.smtpPass),
    hasResendKey: Boolean(ec.resendApiKey),
    mailjetPublicKey: ec.mailjetPublicKey,
    hasMailjetPrivateKey: Boolean(ec.mailjetPrivateKey),
    fromEmail: ec.fromEmail,
    fromName: ec.fromName,
  };
}

export function renderBrandedEmailHtml(cfg, { badge = 'REVCORD DISPATCH', headline, bodyHtml, ctaLabel = null, ctaUrl = null, footerNote = '' }) {
  const appName = esc(cfg.appName || 'RevCord');
  const appUrl = esc(cfg.appUrl || '');
  const ctaBlock = ctaLabel && ctaUrl
    ? `<div style="margin:26px 0 22px;">
        <a href="${esc(ctaUrl)}" target="_blank" style="display:inline-block;background:linear-gradient(135deg,#10f5a8,#06b6d4);color:#041418;font-weight:700;font-size:15px;padding:14px 26px;border-radius:6px;text-decoration:none;letter-spacing:0.01em;">
          ${esc(ctaLabel)} &rarr;
        </a>
      </div>
      <div style="background:#070a10;border:1px solid #1e293b;border-radius:6px;padding:12px 14px;margin-top:12px;font-size:12px;color:#94a3b8;word-break:break-all;">
        Fallback URL: <a href="${esc(ctaUrl)}" style="color:#22d3ee;">${esc(ctaUrl)}</a>
      </div>`
    : '';

  return `<!DOCTYPE html>
<html>
<head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1.0"></head>
<body style="margin:0;padding:0;background:#08090c;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,sans-serif;color:#e4e4e7;">
  <table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="background:#08090c;padding:34px 16px;">
    <tr>
      <td align="center">
        <table role="presentation" width="600" cellspacing="0" cellpadding="0" style="max-width:600px;width:100%;background:#111318;border:1px solid #242731;border-radius:6px;overflow:hidden;">
          <tr>
            <td style="padding:22px 28px;border-bottom:1px solid #242731;">
              <table role="presentation" cellspacing="0" cellpadding="0">
                <tr>
                  <td style="width:36px;height:36px;background:#090a0d;border:1px solid #2f3340;border-radius:6px;text-align:center;vertical-align:middle;">
                    <img src="${appUrl}/assets/revcord-logo.png" width="22" height="22" alt="R" style="display:block;margin:0 auto;">
                  </td>
                  <td style="padding-left:12px;">
                    <div style="font-size:17px;font-weight:700;color:#ffffff;letter-spacing:-0.01em;">${appName}</div>
                    <div style="font-size:11px;font-weight:600;letter-spacing:0.06em;color:#a1a1aa;">${esc(badge)}</div>
                  </td>
                </tr>
              </table>
            </td>
          </tr>
          <tr>
            <td style="padding:28px;">
              <h1 style="margin:0 0 14px;font-size:21px;font-weight:700;color:#ffffff;line-height:1.3;">${esc(headline)}</h1>
              <div style="font-size:15px;line-height:1.65;color:#d4d4d8;">
                ${bodyHtml}
              </div>
              ${ctaBlock}
            </td>
          </tr>
          <tr>
            <td style="padding:18px 28px;background:#0b0d11;border-top:1px solid #242731;font-size:12.5px;color:#71717a;">
              ${footerNote ? `<div style="margin-bottom:6px;">${esc(footerNote)}</div>` : ''}
              <div>Sent by <a href="${appUrl}" style="color:#a5b4fc;text-decoration:none;">${appName}</a> &bull; Discord Community Recovery</div>
            </td>
          </tr>
        </table>
      </td>
    </tr>
  </table>
</body>
</html>`;
}

export async function sendMail(cfg, opts) {
  const ec = await getEffectiveEmailConfig(cfg);
  const to = String(opts.to || '').trim();
  if (!to || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(to)) {
    return { ok: false, provider: ec.activeProvider, error: 'Invalid recipient email address.' };
  }
  if (!ec.configured) {
    return {
      ok: false,
      provider: 'none',
      error: 'Email delivery is not configured. Open Settings -> Email Delivery (SMTP / Gmail App Password / Resend) or set SMTP_* in .env.',
    };
  }

  const html = renderBrandedEmailHtml(cfg, opts);
  const text = opts.text || `${opts.headline}\n\n${opts.ctaUrl ? `Open link: ${opts.ctaUrl}\n` : ''}`;

  try {
    if (ec.activeProvider === 'smtp') {
      const transporter = nodemailer.createTransport({
        host: ec.smtpHost,
        port: ec.smtpPort,
        secure: ec.smtpSecure || ec.smtpPort === 465,
        auth: { user: ec.smtpUser, pass: ec.smtpPass },
        connectionTimeout: 10000,
        greetingTimeout: 10000,
        socketTimeout: 15000,
      });
      const info = await transporter.sendMail({
        from: `"${ec.fromName}" <${ec.fromEmail}>`,
        to: opts.toName ? `"${opts.toName}" <${to}>` : to,
        subject: opts.subject,
        text,
        html,
      });
      await addAuditLog(opts.owner || 'system', 'email', `Email sent via SMTP to ${to}: ${opts.subject}`);
      return { ok: true, provider: 'smtp', messageId: info.messageId || 'sent' };
    }

    if (ec.activeProvider === 'resend') {
      const res = await fetch('https://api.resend.com/emails', {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${ec.resendApiKey}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          from: `${ec.fromName} <${ec.fromEmail}>`,
          to: [to],
          subject: opts.subject,
          html,
          text,
        }),
        signal: AbortSignal.timeout(12000),
      });
      const data = await res.json().catch(() => null);
      if (!res.ok) {
        const msg = data?.message || data?.error || `Resend HTTP ${res.status}`;
        await addAuditLog(opts.owner || 'system', 'email_failed', `Resend failed for ${to}: ${msg}`);
        return { ok: false, provider: 'resend', error: msg };
      }
      await addAuditLog(opts.owner || 'system', 'email', `Email sent via Resend to ${to}: ${opts.subject}`);
      return { ok: true, provider: 'resend', messageId: data?.id || 'sent' };
    }

    if (ec.activeProvider === 'mailjet') {
      const authHdr = 'Basic ' + Buffer.from(`${ec.mailjetPublicKey}:${ec.mailjetPrivateKey}`).toString('base64');
      const res = await fetch('https://api.mailjet.com/v3.1/send', {
        method: 'POST',
        headers: { Authorization: authHdr, 'Content-Type': 'application/json' },
        body: JSON.stringify({
          Messages: [
            {
              From: { Email: ec.fromEmail, Name: ec.fromName },
              To: [{ Email: to, Name: opts.toName || to }],
              Subject: opts.subject,
              TextPart: text,
              HTMLPart: html,
            },
          ],
        }),
        signal: AbortSignal.timeout(12000),
      });
      if (!res.ok) {
        const txt = await res.text().catch(() => '');
        const msg = `Mailjet HTTP ${res.status}${txt ? ': ' + txt.slice(0, 140) : ''}`;
        await addAuditLog(opts.owner || 'system', 'email_failed', `Mailjet failed for ${to}: ${msg}`);
        return { ok: false, provider: 'mailjet', error: msg };
      }
      await addAuditLog(opts.owner || 'system', 'email', `Email sent via Mailjet to ${to}: ${opts.subject}`);
      return { ok: true, provider: 'mailjet', messageId: 'mailjet-ok' };
    }

    return { ok: false, provider: ec.activeProvider, error: 'Unsupported email provider.' };
  } catch (err) {
    const errMsg = err?.message || String(err);
    await logError('EmailSend', `mailer.${ec.activeProvider}`, errMsg);
    await addAuditLog(opts.owner || 'system', 'email_failed', `Email error (${ec.activeProvider}) to ${to}: ${errMsg}`);
    return { ok: false, provider: ec.activeProvider, error: errMsg };
  }
}

export async function sendPasswordResetEmail(cfg, { to, username, resetUrl }) {
  return sendMail(cfg, {
    owner: username,
    to,
    toName: username,
    subject: `🔐 ${cfg.appName} — Reset Your Password`,
    badge: 'PASSWORD RECOVERY',
    headline: `Reset Password for ${username}`,
    bodyHtml: `
      <p style="margin:0 0 12px;">Hey <strong>${esc(username)}</strong>,</p>
      <p style="margin:0 0 12px;">We received a request to reset your <strong>${esc(cfg.appName)}</strong> account password. Click the button below within <strong>30 minutes</strong> to choose a new password:</p>
    `,
    ctaLabel: 'Set New Password',
    ctaUrl: resetUrl,
    footerNote: 'If you did not request this password reset, you can safely ignore this email.',
  });
}

export async function sendWelcomeEmail(cfg, { to, username, dashboardUrl }) {
  return sendMail(cfg, {
    owner: username,
    to,
    toName: username,
    subject: `⚡ Welcome to ${cfg.appName}, ${username}!`,
    badge: 'ACCOUNT ACTIVATED',
    headline: `Welcome to ${cfg.appName} 🛡️`,
    bodyHtml: `
      <p style="margin:0 0 12px;">Hey <strong>${esc(username)}</strong>, your Discord Community Shield workspace is live.</p>
      <p style="margin:0 0 12px;">Next steps inside your dashboard:</p>
      <ul style="margin:0 0 14px;padding-left:20px;color:#cbd5e1;line-height:1.8;">
        <li>🤖 Connect your Discord bot token &amp; OAuth2 secret</li>
        <li>🌐 Create your branded verification portal URL</li>
        <li>⚡ Protect members &amp; pull into any destination server anytime</li>
      </ul>
    `,
    ctaLabel: 'Open Dashboard',
    ctaUrl: dashboardUrl,
  });
}

export async function sendSecurityAlertEmail(cfg, { to, username, eventTitle, eventDetail, ip, settingsUrl }) {
  return sendMail(cfg, {
    owner: username,
    to,
    toName: username,
    subject: `🚨 ${cfg.appName} Security Alert — ${eventTitle}`,
    badge: 'SECURITY ALERT',
    headline: eventTitle,
    bodyHtml: `
      <p style="margin:0 0 12px;">Hey <strong>${esc(username)}</strong>,</p>
      <p style="margin:0 0 12px;">${esc(eventDetail)}</p>
      <div style="background:#070a10;border:1px solid #1e293b;border-radius:6px;padding:12px 14px;font-size:13px;color:#94a3b8;">
        <strong>IP Address:</strong> ${esc(ip || 'Unknown')}<br>
        <strong>Timestamp:</strong> ${esc(new Date().toISOString())}
      </div>
    `,
    ctaLabel: 'Review Security Settings',
    ctaUrl: settingsUrl,
    footerNote: 'You received this because Account Security email alerts are enabled in Settings.',
  });
}

export async function sendTestEmail(cfg, { to, username }) {
  return sendMail(cfg, {
    owner: username,
    to,
    toName: username,
    subject: `${cfg.appName} Test Email — Delivery Confirmed`,
    badge: 'EMAIL DIAGNOSTIC',
    headline: 'Email Delivery Verified',
    bodyHtml: `
      <p style="margin:0 0 12px;">Hey <strong>${esc(username)}</strong>,</p>
      <p style="margin:0 0 12px;">Your <strong>${esc(cfg.appName)}</strong> email configuration is working cleanly. Password resets, team invites, and security alerts will now be delivered straight to inboxes.</p>
    `,
    ctaLabel: 'Return to Settings',
    ctaUrl: `${cfg.appUrl}/dashboard/settings`,
  });
}

export async function sendTeamInviteEmail(cfg, { to, inviter, inviterName, roleLabel, inviteUrl }) {
  const hostName = inviter || inviterName || 'Team Owner';
  return sendMail(cfg, {
    owner: hostName,
    to,
    toName: to,
    subject: `${hostName} invited you to manage servers on ${cfg.appName}`,
    badge: 'TEAM INVITATION',
    headline: `Join ${hostName}'s Team`,
    bodyHtml: `
      <p style="margin:0 0 12px;"><strong>${esc(hostName)}</strong> invited you as a <strong>${esc(roleLabel)}</strong> on <strong>${esc(cfg.appName)}</strong>.</p>
      <p style="margin:0 0 12px;">Click the button below while signed in (or sign up with your account) to accept your workspace permissions:</p>
    `,
    ctaLabel: 'Accept Team Invite',
    ctaUrl: inviteUrl,
    footerNote: 'If you were not expecting this invitation, you can safely ignore this message.',
  });
}

export async function sendMagicLoginEmail(cfg, { to, username, loginUrl }) {
  return sendMail(cfg, {
    owner: username,
    to,
    toName: username,
    subject: `${cfg.appName} Sign-In Link`,
    badge: 'ONE-CLICK SIGN IN',
    headline: `Sign In to ${cfg.appName}`,
    bodyHtml: `
      <p style="margin:0 0 12px;">Hey <strong>${esc(username)}</strong>,</p>
      <p style="margin:0 0 12px;">Click the button below within <strong>15 minutes</strong> to sign in securely to your ${esc(cfg.appName)} account:</p>
    `,
    ctaLabel: `Sign In to ${cfg.appName}`,
    ctaUrl: loginUrl,
    footerNote: 'If you did not request this sign-in link, you can safely ignore this email.',
  });
}
