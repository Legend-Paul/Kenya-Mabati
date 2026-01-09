import { Router } from "express";
import { validateUser } from "../controller/signin.js";

const signinRouter = Router();
signinRouter.post("/", validateUser);
export default signinRouter;
