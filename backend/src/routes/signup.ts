import { Router } from "express";
import { createUser } from "../controller/signup.js";

const signupRouter = Router();
signupRouter.post("/", createUser);
export default signupRouter;
