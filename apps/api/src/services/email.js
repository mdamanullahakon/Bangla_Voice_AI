import { Resend } from "resend";
import { query } from "../db.js";
import winston from "winston";

const logger = winston.createLogger({
  level: "info",
  format: winston.format.json(),
  transports: [new winston.transports.Console()]
});

const resend = process.env.RESEND_API_KEY ? new Resend(process.env.RESEND_API_KEY) : null;
const FROM_EMAIL = process.env.EMAIL_FROM || "noreply@bangla-voice.ai";
const APP_NAME = process.env.APP_NAME || "Bangla Voice AI";

async function sendEmail({ to, subject, html, text }) {
  if (resend) {
    const result = await resend.emails.send({
      from: `${APP_NAME} <${FROM_EMAIL}>`,
      to: [to],
      subject,
      html,
      text
    });

    if (result.error) {
      logger.error("Email send failed", { error: result.error, to, subject });
      throw new Error(`Email send failed: ${result.error.message}`);
    }

    logger.info("Email sent successfully", { to, subject, id: result.data?.id });
    return result.data;
  }

  logger.info("Email (no provider configured)", { to, subject, text });
  return null;
}

export async function sendPasswordResetEmail(email, resetLink) {
  const html = `
    <div style="font-family: system-ui, sans-serif; max-width: 480px; margin: 0 auto;">
      <h2 style="color: #1a1a2e;">Reset Your Password</h2>
      <p>Hello,</p>
      <p>You requested a password reset for your ${APP_NAME} account.</p>
      <p style="margin: 24px 0;">
        <a href="${resetLink}" style="display: inline-block; background: #4f46e5; color: #fff; padding: 12px 24px; border-radius: 6px; text-decoration: none; font-weight: 600;">
          Reset Password
        </a>
      </p>
      <p style="color: #666; font-size: 14px;">
        This link will expire in 1 hour. If you didn't request this, you can safely ignore this email.
      </p>
      <hr style="border: none; border-top: 1px solid #e5e5e5; margin: 24px 0;" />
      <p style="color: #999; font-size: 12px;">
        If the button doesn't work, copy and paste this link into your browser:<br />
        <a href="${resetLink}" style="color: #4f46e5; word-break: break-all;">${resetLink}</a>
      </p>
    </div>
  `;

  const text = `Reset Your Password\n\nYou requested a password reset for your ${APP_NAME} account.\n\nClick this link to reset your password (expires in 1 hour):\n${resetLink}\n\nIf you didn't request this, you can safely ignore this email.`;

  return sendEmail({
    to: email,
    subject: "Reset your password",
    html,
    text
  });
}

export async function sendWelcomeEmail(email, name) {
  const html = `
    <div style="font-family: system-ui, sans-serif; max-width: 480px; margin: 0 auto;">
      <h2 style="color: #1a1a2e;">Welcome to ${APP_NAME}!</h2>
      <p>Hi ${name || "there"},</p>
      <p>Your account has been created successfully. You can now start building your AI voice agents.</p>
      <p>Need help getting started? Check out our documentation or reach out to our support team.</p>
      <hr style="border: none; border-top: 1px solid #e5e5e5; margin: 24px 0;" />
      <p style="color: #999; font-size: 12px;">This is an automated message from ${APP_NAME}.</p>
    </div>
  `;

  return sendEmail({
    to: email,
    subject: `Welcome to ${APP_NAME}!`,
    html,
    text: `Welcome to ${APP_NAME}!\n\nHi ${name || "there"},\n\nYour account has been created successfully. You can now start building your AI voice agents.`
  });
}

export async function sendInvoiceEmail(email, invoiceUrl, amount) {
  const html = `
    <div style="font-family: system-ui, sans-serif; max-width: 480px; margin: 0 auto;">
      <h2 style="color: #1a1a2e;">Your Invoice is Ready</h2>
      <p>Your invoice for ${(amount / 100).toFixed(2)} is now available.</p>
      <p><a href="${invoiceUrl}" style="color: #4f46e5;">View Invoice</a></p>
    </div>
  `;

  return sendEmail({
    to: email,
    subject: "Your invoice is ready",
    html,
    text: `Your invoice for ${(amount / 100).toFixed(2)} is now available. View it here: ${invoiceUrl}`
  });
}

export async function sendAlertEmail(email, subject, body) {
  const html = `
    <div style="font-family: system-ui, sans-serif; max-width: 480px; margin: 0 auto;">
      <h2 style="color: #dc2626;">Alert: ${subject}</h2>
      <p>${body}</p>
    </div>
  `;

  return sendEmail({ to: email, subject, html, text: body });
}

export async function getAlertEmails(tenantId) {
  const result = await query(
    "SELECT email FROM user_tenants ut JOIN users u ON u.id = ut.user_id WHERE ut.tenant_id = $1 AND ut.role = 'admin'",
    [tenantId]
  );
  return result.rows.map(r => r.email);
}
