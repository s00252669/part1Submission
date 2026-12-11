import express from "express";
import { AuthController } from "../controllers/auth.controller";
import { authenticateJWT } from "../middleware/auth.middleware";
import { validate } from "../middleware/validate.middleware";
import { registerZSchema, loginZSchema } from "../models/user.model";

const router = express.Router();
const authController = new AuthController();

router.post('/register', validate(registerZSchema), authController.register);
router.post('/login', validate(loginZSchema), authController.login);
router.get('/me', authenticateJWT, authController.me);
router.post('/refresh', authController.refresh);
router.post('/logout', authController.logout);

export default router;