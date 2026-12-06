import nodemailer from 'nodemailer';
import env from '../config/env.js';
import logger from './logger.js';

let transporter = null;

function getTransporter() {
  if (!env.SMTP_HOST) return null;
  if (!transporter) {
    transporter = nodemailer.createTransport({
      host: env.SMTP_HOST,
      port: env.SMTP_PORT,
      secure: env.SMTP_PORT === 465,
      auth: env.SMTP_USER
        ? {
            user: env.SMTP_USER,
            pass: env.SMTP_PASS,
          }
        : undefined,
    });
  }
  return transporter;
}

export function isEmailConfigured() {
  return Boolean(env.SMTP_HOST);
}

export async function sendEmail({ to, subject, text, html }) {
  const client = getTransporter();
  if (!client) {
    logger.info({ to, subject }, 'SMTP not configured; email delivery skipped (local/adapter fallback)');
    return { delivered: false, reason: 'SMTP_NOT_CONFIGURED' };
  }

  const info = await client.sendMail({
    from: env.SMTP_FROM,
    to,
    subject,
    text,
    html,
  });

  return { delivered: true, messageId: info.messageId };
}
