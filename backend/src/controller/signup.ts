import dotenv from "dotenv";
dotenv.config();
import type { Request, Response } from "express";
import { prisma } from "../lib/prisma.js";
import bcrypt from "bcryptjs";
import { body, validationResult } from "express-validator";
import sendEmailVerification from "../util/sendEmailVerification.js";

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
