import { Router } from "express";
import {
  verifyVerificationEmail,
  resendVerificationEmail,
} from "../controller/verificationEmail.js";

const verificationEmailRouter = Router();
verificationEmailRouter.put("/verify", verifyVerificationEmail);
verificationEmailRouter.put("/resend", resendVerificationEmail);
export default verificationEmailRouter;
