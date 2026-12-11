import express from "express";
import { BuildController } from "../controllers/build.controller";
import { authenticateJWT } from "../middleware/auth.middleware";
import { validate } from "../middleware/validate.middleware";
import { createBuildZSchema, updateBuildZSchema } from "../models/build.model";

const router = express.Router();
const buildController = new BuildController();

router.get('/', buildController.getBuilds);
router.get('/:id', buildController.getBuildById);
router.get('/:id/compatibility', buildController.getCompatibility);
router.post('/', authenticateJWT, validate(createBuildZSchema), buildController.createBuild);
router.put('/:id', authenticateJWT, validate(updateBuildZSchema), buildController.updateBuild);
router.delete('/:id', authenticateJWT, buildController.deleteBuild);

export default router;
