import jwt from "jsonwebtoken";
import nodemailer from "nodemailer";
import { prisma } from "../lib/prisma.js";

const transporter = nodemailer.createTransport({
  service: "gmail",
  auth: {
    user: process.env.EMAIL_USER,
    pass: process.env.EMAIL_PASS,
  },
});

const sendEmailVerification = async (
  email: string,
  userId: string
): Promise<void> => {
  if (!process.env.JWT_SECRET) {
    throw new Error("JWT_SECRET not configured");
  }

  const token = jwt.sign({ userId }, process.env.JWT_SECRET, {
    expiresIn: "5m",
  });

  const url = `${
    process.env.FRONTEND_URL || "http://localhost:3000"
  }/auth/verification-email/verify?token=${token}`;

  await prisma.verificationToken.deleteMany({
    where: { userId },
  });
  const expiresAt = new Date(Date.now() + 5 * 60 * 1000);

  await prisma.verificationToken.create({
    data: {
      userId,
      token,
      expiresAt,
    },
  });

  await transporter.sendMail({
    from: process.env.EMAIL_USER,
    to: email,
    subject: "Verify your email",
    html: `
      <h2>Welcome!</h2>
      <p>Click <a href="${url}">here</a> to verify your account.</p>
      <p><strong>This link expires in 5 minutes.</strong></p>
      <p>If you didn't create an account, please ignore this email.</p>
    `,
  });
};

export default sendEmailVerification;
