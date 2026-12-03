import fs from 'fs/promises';
import path from 'path';
import { env } from '../config/env';

export interface OutboundEmail {
  to: string;
  subject: string;
  text: string;
  html: string;
  meta?: {
    type: 'PASSWORD_RESET';
    resetToken?: string;
    expiresAt?: string;
  };
}

const DEV_OUTBOX_DIR = path.resolve(process.cwd(), 'tmp', 'mail-outbox');
const DEV_OUTBOX_FILE = path.join(DEV_OUTBOX_DIR, 'emails.jsonl');

// In-memory capture used only when NODE_ENV === 'test'
const capturedTestEmails: OutboundEmail[] = [];

export function getCapturedTestEmails(): ReadonlyArray<OutboundEmail> {
  return capturedTestEmails;
}

export function clearCapturedTestEmails(): void {
  capturedTestEmails.length = 0;
}

export async function sendMail(email: OutboundEmail): Promise<void> {
  if (env.MAIL_PROVIDER === 'disabled') {
    return;
  }

  if (env.MAIL_PROVIDER === 'dev_sink') {
    if (env.NODE_ENV === 'production') {
      throw new Error('dev_sink mail provider is prohibited in production.');
    }

    if (env.NODE_ENV === 'test') {
      capturedTestEmails.push(email);
      return;
    }

    await fs.mkdir(DEV_OUTBOX_DIR, { recursive: true });
    const entry = JSON.stringify({
      sentAt: new Date().toISOString(),
      from: env.MAIL_FROM,
      to: email.to,
      subject: email.subject,
      text: email.text,
      html: email.html,
    });
    await fs.appendFile(DEV_OUTBOX_FILE, `${entry}\n`, 'utf8');
    return;
  }

  if (env.MAIL_PROVIDER === 'webhook') {
    if (!env.MAIL_WEBHOOK_URL) {
      throw new Error('MAIL_WEBHOOK_URL is not configured.');
    }

    const headers: Record<string, string> = {
      'Content-Type': 'application/json',
    };
    if (env.MAIL_WEBHOOK_API_KEY) {
      headers.Authorization = `Bearer ${env.MAIL_WEBHOOK_API_KEY}`;
    }

    const response = await fetch(env.MAIL_WEBHOOK_URL, {
      method: 'POST',
      headers,
      body: JSON.stringify({
        from: env.MAIL_FROM,
        to: email.to,
        subject: email.subject,
        text: email.text,
        html: email.html,
      }),
    });

    if (!response.ok) {
      throw new Error(`Mail webhook delivery failed with status ${response.status}`);
    }
  }
}

export async function sendPasswordResetEmail(input: {
  to: string;
  fullName: string;
  rawToken: string;
  expiresAt: Date;
}): Promise<void> {
  const resetUrl = `${env.APP_BASE_URL}/reset-password?token=${encodeURIComponent(input.rawToken)}`;
  const expiresIso = input.expiresAt.toISOString();

  await sendMail({
    to: input.to,
    subject: 'Deva Photography Studio — Password Reset Request',
    text:
      `Hello ${input.fullName},\n\n` +
      `We received a request to reset your PSMS password.\n` +
      `Use the link below before ${expiresIso} (single-use):\n` +
      `${resetUrl}\n\n` +
      `If you did not request this, you can safely ignore this message.`,
    html:
      `<p>Hello ${input.fullName},</p>` +
      `<p>We received a request to reset your PSMS password.</p>` +
      `<p><a href="${resetUrl}">Reset your password</a> (expires at ${expiresIso}, single-use).</p>` +
      `<p>If you did not request this, you can safely ignore this message.</p>`,
    meta:
      env.NODE_ENV === 'test'
        ? {
            type: 'PASSWORD_RESET',
            resetToken: input.rawToken,
            expiresAt: expiresIso,
          }
        : undefined,
  });
}
