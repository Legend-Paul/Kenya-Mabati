import dotenv from "dotenv";
dotenv.config();
import type { Request, Response } from "express";
import { prisma } from "../lib/prisma.js";
import jwt from "jsonwebtoken";

interface verificationEmailRequest extends Request {
  query: {
    token: string;
  };
}

// Verify email endpoint
export const verificationEmail = async (
  req: verificationEmailRequest,
  res: Response
): Promise<void> => {
  const { token } = req.query;

  try {
    // Verify JWT token
    if (!process.env.JWT_SECRET) {
      throw new Error("JWT_SECRET not configured");
    }

    const decoded = jwt.verify(token, process.env.JWT_SECRET) as {
      userId: string;
    };

    // Find verification token in database
    const verificationToken = await prisma.verificationToken.findUnique({
      where: { token },
      include: { user: true },
    });

    if (!verificationToken) {
      res.status(404).json({ error: "Invalid verification token" });
      return;
    }

    // Check if user ID matches
    if (verificationToken.userId !== decoded.userId) {
      res.status(400).json({ error: "Token mismatch" });
      return;
    }

    // Check if token has expired
    if (verificationToken.expiresAt < new Date()) {
      res.status(400).json({
        error: "Verification token has expired. Please request a new one.",
      });
      return;
    }

    // Check if already verified
    if (verificationToken.user.isVerified) {
      res.status(400).json({ error: "Email already verified" });
      return;
    }

    // Update user as verified and delete token
    await prisma.$transaction([
      prisma.user.update({
        where: { id: decoded.userId },
        data: { isVerified: true },
      }),
      prisma.verificationToken.delete({
        where: { token },
      }),
    ]);

    res.status(200).json({
      message: "Email verified successfully! You can now log in.",
    });
  } catch (error) {
    console.error("Error verifying email:", error);

    if (error instanceof jwt.TokenExpiredError) {
      res.status(400).json({
        error: "Token has expired. Please request a new verification email.",
      });
      return;
    }

    if (error instanceof jwt.JsonWebTokenError) {
      res.status(400).json({ error: "Invalid token" });
      return;
    }

    res.status(500).json({ message: "Failed to verify email" });
  }
};
