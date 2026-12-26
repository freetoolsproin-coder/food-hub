// Sends email through any mailbox with SMTP (for example Gmail with an app password) or Resend.
export const mailReady = () => Boolean((process.env.SMTP_HOST && process.env.SMTP_USER && process.env.SMTP_PASS) || (process.env.RESEND_API_KEY && process.env.MAIL_FROM));

let transport;
export async function sendMail(to, subject, text) {
  if (process.env.SMTP_HOST) {
    if (!transport) {
      const { default: nodemailer } = await import('nodemailer');
      const port = Number(process.env.SMTP_PORT) || 465;
      transport = nodemailer.createTransport({ host: process.env.SMTP_HOST, port, secure: port === 465, requireTLS: port !== 465 && process.env.SMTP_HOST !== '127.0.0.1', auth: { user: process.env.SMTP_USER, pass: process.env.SMTP_PASS }, connectionTimeout: 5000, greetingTimeout: 5000, socketTimeout: 8000 });
    }
    await transport.sendMail({ from: process.env.MAIL_FROM || process.env.SMTP_USER, to, subject, text });
    return;
  }
  const response = await fetch(process.env.RESEND_URL || 'https://api.resend.com/emails', {
    method: 'POST', headers: { Authorization: `Bearer ${process.env.RESEND_API_KEY}`, 'Content-Type': 'application/json' }, signal: AbortSignal.timeout(5000),
    body: JSON.stringify({ from: process.env.MAIL_FROM, to: [to], subject, text }),
  });
  if (!response.ok) throw new Error(`email service answered ${response.status}`);
}
