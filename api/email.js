import nodemailer from "nodemailer";
import { Resend } from "resend";

const isProduction = process.env.NODE_ENV === "production";

if (!process.env.MAIL_FROM) {
  throw new Error("MAIL_FROM is required");
}

if (isProduction && !process.env.RESEND_API_KEY) {
  throw new Error("RESEND_API_KEY is required in production");
}
const resend = isProduction
  ? new Resend(process.env.RESEND_API_KEY)
  : null;


// Development and tests send SMTP mail to Mailpit. Production uses Resend.
const transporter = isProduction
  ? null
  : nodemailer.createTransport({
      host: process.env.SMTP_HOST,
      port: Number(process.env.SMTP_PORT || 1025),
      secure: false,
    });


export async function sendEmail({ to, subject, text }) {
  const message = {
    from: process.env.MAIL_FROM,
    to,
    subject,
    text,
  };

  if (isProduction) {
    const { error } = await resend.emails.send(message);

    if (error) {
      throw new Error(`Resend email delivery failed: ${error.message}`);
    }

    return;
  }

  await transporter.sendMail(message);
}