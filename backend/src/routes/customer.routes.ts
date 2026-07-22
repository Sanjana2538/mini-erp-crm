import { Router } from "express";
import { authenticate, authorize } from "../middleware/auth";
import { validateBody } from "../middleware/validate";
import { customerSchema, customerUpdateSchema, followUpSchema } from "../utils/schemas";
import {
  addFollowUp,
  createCustomer,
  getCustomer,
  listCustomers,
  updateCustomer,
} from "../controllers/customer.controller";

const router = Router();

router.use(authenticate);

// All authenticated roles can view customers (sales/accounts/warehouse/admin)
router.get("/", listCustomers);
router.get("/:id", getCustomer);

// Only Admin and Sales can create/edit customer records
router.post("/", authorize("ADMIN", "SALES"), validateBody(customerSchema), createCustomer);
router.put("/:id", authorize("ADMIN", "SALES"), validateBody(customerUpdateSchema), updateCustomer);
router.post("/:id/follow-ups", authorize("ADMIN", "SALES"), validateBody(followUpSchema), addFollowUp);

export default router;
