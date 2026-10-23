import nodemailer from "nodemailer";

// For Local development: delivers to Mailpit.
const transporter = nodemailer.createTransport({
  host: process.env.SMTP_HOST,
  port: Number(process.env.SMTP_PORT || 1025),
  secure: false,
});

export async function sendEmail({ to, subject, text }) {
  await transporter.sendMail({
    from: process.env.MAIL_FROM,
    to,
    subject,
    text,
  });
}