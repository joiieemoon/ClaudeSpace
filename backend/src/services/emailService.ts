import nodemailer from 'nodemailer';
import { env } from '../config/env.js';

export interface EmailAlertPayload {
  to: string[];
  subject: string;
  text: string;
}

export interface EmailSender {
  sendAdminAlert(payload: EmailAlertPayload): Promise<void>;
}

export const nodemailerEmailSender: EmailSender = {
  async sendAdminAlert(payload) {
    const recipients =
      env.ADMIN_ALERT_EMAIL.trim().length > 0
        ? env.ADMIN_ALERT_EMAIL.split(',')
            .map((e) => e.trim())
            .filter(Boolean)
        : payload.to;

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

    const transporter = nodemailer.createTransport({
      host: env.SMTP_HOST,
      port: env.SMTP_PORT,
      secure: env.SMTP_PORT === 465,
      auth: {
        user: env.SMTP_USER,
        pass: env.SMTP_PASS,
      },
    });

    await transporter.sendMail({
      from: env.SMTP_FROM || env.SMTP_USER,
      to: recipients.join(', '),
      subject: payload.subject,
      text: payload.text,
    });
    console.log(`[EmailAlertSent] to=${recipients.join(',')} subject="${payload.subject}"`);
  },
};
