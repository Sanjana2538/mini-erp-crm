import { Request, Response } from "express";
import { prisma } from "../config/db";
import { asyncHandler } from "../utils/asyncHandler";
import { ApiError } from "../utils/ApiError";
import { getPagination, paginatedResponse } from "../utils/pagination";
import { Prisma } from "@prisma/client";

async function generateChallanNumber(tx: Prisma.TransactionClient) {
  const year = new Date().getFullYear();
  const prefix = `CH-${year}-`;
  const count = await tx.challan.count({ where: { challanNumber: { startsWith: prefix } } });
  const next = String(count + 1).padStart(4, "0");
  return `${prefix}${next}`;
}

export const listChallans = asyncHandler(async (req: Request, res: Response) => {
  const { page, limit, skip } = getPagination(req);
  const { status, customerId } = req.query;

  const where: Prisma.ChallanWhereInput = {};
  if (status) where.status = String(status) as Prisma.EnumChallanStatusFilter["equals"];
  if (customerId) where.customerId = String(customerId);

  const [data, total] = await Promise.all([
    prisma.challan.findMany({
      where,
      skip,
      take: limit,
      orderBy: { createdAt: "desc" },
      include: { customer: { select: { id: true, name: true, businessName: true } }, items: true },
    }),
    prisma.challan.count({ where }),
  ]);

  res.json(paginatedResponse(data, total, page, limit));
});

export const getChallan = asyncHandler(async (req: Request, res: Response) => {
  const challan = await prisma.challan.findUnique({
    where: { id: req.params.id },
    include: { customer: true, items: { include: { product: { select: { id: true, sku: true, name: true } } } } },
  });
  if (!challan) throw new ApiError(404, "Challan not found");
  res.json(challan);
});

// Create a challan (Draft by default, or Confirmed directly).
// Product name/SKU/price are captured as a snapshot at creation time so
// later product edits never retroactively change historical challans.
// If created directly as CONFIRMED, stock is validated and reduced
// atomically - it will never go negative.
export const createChallan = asyncHandler(async (req: Request, res: Response) => {
  const { customerId, items, status } = req.body as {
    customerId: string;
    items: { productId: string; quantity: number }[];
    status?: "DRAFT" | "CONFIRMED";
  };

  const result = await prisma.$transaction(async (tx) => {
    const customer = await tx.customer.findUnique({ where: { id: customerId } });
    if (!customer) throw new ApiError(404, "Customer not found");

    const productIds = items.map((i) => i.productId);
    const products = await tx.product.findMany({ where: { id: { in: productIds } } });

    if (products.length !== productIds.length) {
      throw new ApiError(400, "One or more products in the challan do not exist");
    }

    const productMap = new Map(products.map((p) => [p.id, p]));
    const desiredStatus = status ?? "DRAFT";

    // If confirming immediately, validate stock BEFORE writing anything
    if (desiredStatus === "CONFIRMED") {
      for (const item of items) {
        const product = productMap.get(item.productId)!;
        if (product.stock < item.quantity) {
          throw new ApiError(
            400,
            `Insufficient stock for '${product.name}' (SKU ${product.sku}). Available: ${product.stock}, requested: ${item.quantity}`
          );
        }
      }
    }

    const totalQuantity = items.reduce((sum, i) => sum + i.quantity, 0);
    const challanNumber = await generateChallanNumber(tx);

    const challan = await tx.challan.create({
      data: {
        challanNumber,
        customerId,
        totalQuantity,
        status: desiredStatus,
        createdById: req.user?.id,
        items: {
          create: items.map((item) => {
            const product = productMap.get(item.productId)!;
            return {
              productId: product.id,
              quantity: item.quantity,
              productNameSnapshot: product.name,
              skuSnapshot: product.sku,
              unitPriceSnapshot: product.unitPrice,
            };
          }),
        },
      },
      include: { items: true, customer: true },
    });

    // Reduce stock + log movement only when confirmed
    if (desiredStatus === "CONFIRMED") {
      for (const item of items) {
        const product = productMap.get(item.productId)!;
        await tx.product.update({
          where: { id: product.id },
          data: { stock: { decrement: item.quantity } },
        });
        await tx.stockMovement.create({
          data: {
            productId: product.id,
            quantity: item.quantity,
            movementType: "OUT",
            reason: `Sales challan ${challanNumber} confirmed`,
            createdById: req.user?.id,
          },
        });
      }
    }

    return challan;
  });

  res.status(201).json(result);
});

// Update a DRAFT challan's items/customer. Only drafts are editable -
// confirmed challans are immutable to keep stock movement history accurate.
export const updateChallan = asyncHandler(async (req: Request, res: Response) => {
  const { customerId, items } = req.body as {
    customerId?: string;
    items?: { productId: string; quantity: number }[];
  };

  const result = await prisma.$transaction(async (tx) => {
    const existing = await tx.challan.findUnique({ where: { id: req.params.id }, include: { items: true } });
    if (!existing) throw new ApiError(404, "Challan not found");
    if (existing.status !== "DRAFT") {
      throw new ApiError(400, `Only DRAFT challans can be edited. This challan is ${existing.status}`);
    }

    if (items) {
      const productIds = items.map((i) => i.productId);
      const products = await tx.product.findMany({ where: { id: { in: productIds } } });
      if (products.length !== productIds.length) {
        throw new ApiError(400, "One or more products in the challan do not exist");
      }
      const productMap = new Map(products.map((p) => [p.id, p]));

      await tx.challanItem.deleteMany({ where: { challanId: existing.id } });
      await tx.challanItem.createMany({
        data: items.map((item) => {
          const product = productMap.get(item.productId)!;
          return {
            challanId: existing.id,
            productId: product.id,
            quantity: item.quantity,
            productNameSnapshot: product.name,
            skuSnapshot: product.sku,
            unitPriceSnapshot: product.unitPrice,
          };
        }),
      });
    }

    const totalQuantity = items ? items.reduce((s, i) => s + i.quantity, 0) : undefined;

    return tx.challan.update({
      where: { id: existing.id },
      data: {
        customerId: customerId ?? undefined,
        totalQuantity,
      },
      include: { items: true, customer: true },
    });
  });

  res.json(result);
});

// Transition a challan's status. DRAFT -> CONFIRMED reduces stock
// (validated so it never goes negative). CONFIRMED -> CANCELLED restores
// stock. Any other transition is rejected.
export const updateChallanStatus = asyncHandler(async (req: Request, res: Response) => {
  const { status: nextStatus } = req.body as { status: "DRAFT" | "CONFIRMED" | "CANCELLED" };

  const result = await prisma.$transaction(async (tx) => {
    const challan = await tx.challan.findUnique({ where: { id: req.params.id }, include: { items: true } });
    if (!challan) throw new ApiError(404, "Challan not found");

    if (challan.status === nextStatus) {
      return challan;
    }

    if (challan.status === "DRAFT" && nextStatus === "CONFIRMED") {
      // Validate stock for every line item first
      for (const item of challan.items) {
        const product = await tx.product.findUnique({ where: { id: item.productId } });
        if (!product) throw new ApiError(400, `Product in challan no longer exists`);
        if (product.stock < item.quantity) {
          throw new ApiError(
            400,
            `Insufficient stock for '${item.productNameSnapshot}' (SKU ${item.skuSnapshot}). Available: ${product.stock}, requested: ${item.quantity}`
          );
        }
      }
      for (const item of challan.items) {
        await tx.product.update({ where: { id: item.productId }, data: { stock: { decrement: item.quantity } } });
        await tx.stockMovement.create({
          data: {
            productId: item.productId,
            quantity: item.quantity,
            movementType: "OUT",
            reason: `Sales challan ${challan.challanNumber} confirmed`,
            createdById: req.user?.id,
          },
        });
      }
    } else if (challan.status === "CONFIRMED" && nextStatus === "CANCELLED") {
      // Restore stock for a cancelled, previously-confirmed challan
      for (const item of challan.items) {
        await tx.product.update({ where: { id: item.productId }, data: { stock: { increment: item.quantity } } });
        await tx.stockMovement.create({
          data: {
            productId: item.productId,
            quantity: item.quantity,
            movementType: "IN",
            reason: `Sales challan ${challan.challanNumber} cancelled - stock restored`,
            createdById: req.user?.id,
          },
        });
      }
    } else if (challan.status === "DRAFT" && nextStatus === "CANCELLED") {
      // No stock was ever deducted, nothing to restore
    } else {
      throw new ApiError(400, `Cannot change status from ${challan.status} to ${nextStatus}`);
    }

    return tx.challan.update({
      where: { id: challan.id },
      data: { status: nextStatus },
      include: { items: true, customer: true },
    });
  });

  res.json(result);
});
