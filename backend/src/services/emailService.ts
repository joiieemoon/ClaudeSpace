import nodemailer, { type Transporter } from 'nodemailer';
import { env } from '../config/env.js';

export interface EmailAlertPayload {
  to: string[];
  subject: string;
  text: string;
}

export interface EmailSender {
  sendAdminAlert(payload: EmailAlertPayload): Promise<void>;
}

/**
 * Alert recipients are the active ADMIN accounts in the database plus anyone
 * listed in ADMIN_ALERT_EMAIL, so day-to-day admins and a fixed monitoring
 * address both stay in the loop without editing the database.
 */
export function resolveAlertRecipients(dbAdminEmails: string[]): string[] {
  const configured = env.ADMIN_ALERT_EMAIL.split(',')
    .map((email) => email.trim())
    .filter(Boolean);

  const seen = new Set<string>();
  const recipients: string[] = [];

  for (const email of [...configured, ...dbAdminEmails]) {
    const key = email.toLowerCase();
    if (seen.has(key)) continue;
    seen.add(key);
    recipients.push(email);
  }

  return recipients;
}

let cachedTransporter: Transporter | null = null;

function getTransporter(): Transporter {
  if (!cachedTransporter) {
    cachedTransporter = nodemailer.createTransport({
      host: env.SMTP_HOST,
      port: env.SMTP_PORT,
      secure: env.SMTP_PORT === 465,
      auth: {
        user: env.SMTP_USER,
        pass: env.SMTP_PASS,
      },
      pool: true,
      maxConnections: 1,
    });
  }
  return cachedTransporter;
}

export const nodemailerEmailSender: EmailSender = {
  async sendAdminAlert(payload) {
    const recipients = payload.to.filter(Boolean);
    if (recipients.length === 0) {
      return;
    }

    if (!env.SMTP_USER || !env.SMTP_PASS) {
      console.log('[EmailAlertPreview]', {
        to: recipients,
        subject: payload.subject,
        text: payload.text,
      });
      return;
    }

    await getTransporter().sendMail({
      from: env.SMTP_FROM || env.SMTP_USER,
      to: recipients.join(', '),
      subject: payload.subject,
      text: payload.text,
    });
    console.log(
      `[EmailAlertSent] to=${recipients.join(',')} subject="${payload.subject}"`,
    );
  },
};
