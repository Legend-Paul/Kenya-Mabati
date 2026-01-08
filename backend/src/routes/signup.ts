import { Router } from "express";
import { createUser } from "../controller/signup";

const signupRouter = Router();
signupRouter.post("/", createUser);
export default signupRouter;
