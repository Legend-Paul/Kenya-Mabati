import dotenv from "dotenv";
dotenv.config();
import type { Request, Response } from "express";
import { prisma } from "../lib/prisma.js";
import bcrypt from "bcryptjs";
import { body, validationResult } from "express-validator";
import jwt from "jsonwebtoken";

const validate = [
  body("email").trim().isEmail().withMessage("Must be a valid email"),
  body("password")
    .trim()
    .isLength({ min: 8 })
    .withMessage("Password must be atleast 8 characters"),
];

interface ValidateRequest extends Request {
  body: {
    email: string;
    password: string;
  };
}

export const validateUser = [
  ...validate,
  async (req: ValidateRequest, res: Response) => {
    const errors = validationResult(req);
    if (!errors.isEmpty()) {
      res.status(400).json({ errors: errors.array() });
      return;
    }

    const { email, password } = req.body;

    try {
      const userExist = await prisma.user.findUnique({
        where: {
          email,
        },
      });

      if (!userExist) {
        res.status(400).json({ error: "Invalid email or password" });
        return;
      }
      const isPasswordValid = await bcrypt.compare(
        password,
        userExist.password
      );

      if (!isPasswordValid) {
        res.status(401).json({ error: "Invalid email or password" });
        return;
      }

      const user = { ...userExist, password: undefined };
      const token = jwt.sign(user, process.env.JWT_SECRET as string, {
        expiresIn: "7days",
      });

      res.status(200).json({
        user,
        token: `Bearer ${token}`,
        message: "Logged in successifully",
      });
    } catch (error) {
      console.log(error);
      res.status(500).json({ error: "Failed to sign in user" });
    }
  },
];
