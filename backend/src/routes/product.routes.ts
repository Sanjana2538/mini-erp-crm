import { Router } from "express";
import { authenticate, authorize } from "../middleware/auth";
import { validateBody } from "../middleware/validate";
import { productSchema, productUpdateSchema, stockMovementSchema } from "../utils/schemas";
import {
  addStockMovement,
  createProduct,
  getProduct,
  listProducts,
  updateProduct,
} from "../controllers/product.controller";

const router = Router();

router.use(authenticate);

router.get("/", listProducts);
router.get("/:id", getProduct);

// Admin and Warehouse manage the product catalog and stock
router.post("/", authorize("ADMIN", "WAREHOUSE"), validateBody(productSchema), createProduct);
router.put("/:id", authorize("ADMIN", "WAREHOUSE"), validateBody(productUpdateSchema), updateProduct);
router.post(
  "/:id/stock-movements",
  authorize("ADMIN", "WAREHOUSE"),
  validateBody(stockMovementSchema),
  addStockMovement
);

export default router;
