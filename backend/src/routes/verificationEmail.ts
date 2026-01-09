import { Router } from "express";
import { verificationEmail } from "../controller/verificationEmail.js";

const verificationEmailRouter = Router();
verificationEmailRouter.put("/verify", verificationEmail);
export default verificationEmailRouter;
