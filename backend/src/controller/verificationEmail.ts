import dotenv from "dotenv";
dotenv.config();
import type { Request, Response } from "express";
import { prisma } from "../lib/prisma.js";
import jwt from "jsonwebtoken";
import { body, validationResult } from "express-validator";
import sendEmailVerification from "../util/sendEmailVerification.js";

const validate = [
  body("userId").trim().isString().withMessage("User id must be a string"),
  body("email").trim().isEmail().withMessage("Must be a valid email"),
];

interface verificationEmailRequest extends Request {
  query: {
    token: string;
  };
}

// Verify email endpoint
export const verifyVerificationEmail = async (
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

// resend email verification
interface ResendRequest extends Request {
  body: {
    userId: string;
    email: string;
  };
}

export const resendVerificationEmail = [
  ...validate,
  async (req: ResendRequest, res: Response) => {
    const errors = validationResult(req);
    if (!errors.isEmpty()) {
      res.status(400).json({ errors: errors.array() });
      return;
    }

    const { userId, email } = req.body;

    try {
      const userExist = await prisma.user.findFirst({
        where: {
          AND: { id: userId, email },
        },
      });

      if (!userExist) {
        res.status(400).json({ error: "User not found" });
        return;
      }

      if (userExist.isVerified) {
        res.status(400).json({ error: "User is verified" });
        return;
      }

      try {
        await sendEmailVerification(email, userId);
        res.status(201).json({
          message: "Verification sent successifully",
          user: userExist,
          expiresIn: "5 minutes",
        });

        return;
      } catch (emailError) {
        console.error("Failed to send verification email:", emailError);
        res.status(201).json({
          message: "Failed to send verification",
          user: userExist,
        });
      }
    } catch (error) {
      console.error(error);
      res.status(500).json({ error: "Failed to resend email verification" });
    }
  },
];
