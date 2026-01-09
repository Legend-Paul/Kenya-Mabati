import dotenv from "dotenv";
dotenv.config(); // Load environment variables FIRST

import type { Request, Response } from "express";
import { prisma } from "../lib/prisma.js";
import bcrypt from "bcryptjs";
import jwt from "jsonwebtoken";
import nodemailer from "nodemailer";
import { body, validationResult } from "express-validator";

const validate = [
  body("email").trim().isEmail().withMessage("Invalid email format"),
  body("name")
    .trim()
    .isLength({ min: 3 })
    .withMessage("Name must be at least 3 characters long"),
  body("phone")
    .optional()
    .isMobilePhone("en-KE")
    .withMessage("Invalid phone number")
    .isLength({ min: 13, max: 13 })
    .withMessage("Invalid phone number"),
  body("role")
    .isIn(["ADMIN", "CUSTOMER", "SELLER"])
    .withMessage("Invalid role"),
  body("password")
    .trim()
    .isLength({ min: 8 })
    .withMessage("Password must be at least 8 characters long"),
  body("confirmPassword")
    .trim()
    .custom((value, { req }) => value === req.body.password)
    .withMessage("Passwords do not match"),
];

interface UserRequest extends Request {
  body: {
    email: string;
    name: string;
    phone?: string;
    role: "ADMIN" | "CUSTOMER" | "SELLER";
    password: string;
  };
}

const transporter = nodemailer.createTransport({
  service: "gmail",
  auth: {
    user: process.env.EMAIL_USER,
    pass: process.env.EMAIL_PASS,
  },
});

const createUserHandler = async (
  req: UserRequest,
  res: Response
): Promise<void> => {
  const errors = validationResult(req);
  if (!errors.isEmpty()) {
    res.status(400).json({ errors: errors.array() });
    return;
  }

  const { email, name, phone, role, password } = req.body;

  const hashedPassword = await bcrypt.hash(password, 10);

  try {
    const userExist = await prisma.user.findUnique({
      where: { email },
    });

    if (userExist?.isVerified) {
      res.status(409).json({ error: "User with this email already exists" });
      return;
    }
    // resend confirmation if user not verified
    if (userExist && !userExist?.isVerified) {
      try {
        await sendEmailVerification(userExist.email, userExist.id);
        res.status(201).json({
          message:
            "User created successfully. Please check your email to verify your account.",
          user: userExist,
          expiresIn: "5 minutes",
        });
        return;
      } catch (emailError) {
        console.error("Failed to send verification email:", emailError);
        res.status(201).json({
          message:
            "User created but failed to send verification email. Please request a new one.",
          user: userExist,
        });
      }
    }

    const newUser = await prisma.user.create({
      data: {
        email,
        name,
        phone: phone || null,
        role,
        password: hashedPassword,
      },
      select: {
        id: true,
        email: true,
        name: true,
        phone: true,
        role: true,
        createdAt: true,
      },
    });

    try {
      await sendEmailVerification(newUser.email, newUser.id);
      res.status(201).json({
        message:
          "User created successfully. Please check your email to verify your account.",
        user: newUser,
        expiresIn: "5 minutes",
      });
    } catch (emailError) {
      console.error("Failed to send verification email:", emailError);
      res.status(201).json({
        message:
          "User created but failed to send verification email. Please request a new one.",
        user: newUser,
      });
    }
  } catch (error) {
    console.error("Error creating user:", error);
    res.status(500).json({ message: "Failed to create user" });
  }
};

export const createUser = [...validate, createUserHandler];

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
  }/verify-email?token=${token}`;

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
