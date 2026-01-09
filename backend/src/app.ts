import express, {
  type Request,
  type Response,
  type NextFunction,
} from "express";
import "dotenv/config";
import signinRouter from "./routes/signin.js";
import signupRouter from "./routes/signup.js";
import verificationEmailRoute from "./routes/verificationEmail.js";
import forgotPasswordRoute from "./routes/forgotPassword.js";
import passport from "passport";
import passportConfig from "./auth/passport.js";

const app = express();
const PORT = process.env.PORT || 3000;
passportConfig(passport);

// Middleware
app.use(express.json());
app.use(express.urlencoded({ extended: true }));

// Auth Routes
app.use("/auth/signin", signinRouter);
app.use("/auth/signup", signupRouter);
app.use("/auth/verification-email", verificationEmailRoute);
app.use("/auth/forgot-password", forgotPasswordRoute);

// error handling middleware
app.use((error: Error, req: Request, res: Response, next: NextFunction) => {
  console.error(error.stack);
  res.status(500).send("Something broke!");
});

// Start the server
app.listen(PORT, () => {
  console.log(`Server is running on port ${PORT}`);
});
