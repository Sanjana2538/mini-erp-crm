import { Router } from "express";
import { authenticate, authorize } from "../middleware/auth";
import { validateBody } from "../middleware/validate";
import { challanStatusSchema, createChallanSchema, updateChallanSchema } from "../utils/schemas";
import {
  createChallan,
  getChallan,
  listChallans,
  updateChallan,
  updateChallanStatus,
} from "../controllers/challan.controller";

const router = Router();

router.use(authenticate);

router.get("/", listChallans);
router.get("/:id", getChallan);

// Sales creates and edits challans; Admin can too
router.post("/", authorize("ADMIN", "SALES"), validateBody(createChallanSchema), createChallan);
router.put("/:id", authorize("ADMIN", "SALES"), validateBody(updateChallanSchema), updateChallan);

// Status changes (confirm/cancel) - Sales, Warehouse or Admin, since
// warehouse may confirm dispatch and accounts/admin may need to cancel
router.patch(
  "/:id/status",
  authorize("ADMIN", "SALES", "WAREHOUSE"),
  validateBody(challanStatusSchema),
  updateChallanStatus
);

export default router;
