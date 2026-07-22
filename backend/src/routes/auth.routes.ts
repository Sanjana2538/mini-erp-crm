import { Router } from "express";
import { login, register, me } from "../controllers/auth.controller";
import { validateBody } from "../middleware/validate";
import { loginSchema, registerSchema } from "../utils/schemas";
import { authenticate, authorize } from "../middleware/auth";

const router = Router();

router.post("/login", validateBody(loginSchema), login);

// Only an existing ADMIN can create new users. Demo users for all four
// roles are created via `npm run prisma:seed` for initial access.
router.post("/register", authenticate, authorize("ADMIN"), validateBody(registerSchema), register);

router.get("/me", authenticate, me);

export default router;
