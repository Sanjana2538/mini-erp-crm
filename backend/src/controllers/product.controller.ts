import { Request, Response } from "express";
import { prisma } from "../config/db";
import { asyncHandler } from "../utils/asyncHandler";
import { ApiError } from "../utils/ApiError";
import { getPagination, paginatedResponse } from "../utils/pagination";
import { Prisma } from "@prisma/client";

export const listProducts = asyncHandler(async (req: Request, res: Response) => {
  const { page, limit, skip } = getPagination(req);
  const { search, lowStock, category } = req.query;

  const where: Prisma.ProductWhereInput = {};
  if (search) {
    const s = String(search);
    where.OR = [
      { name: { contains: s, mode: "insensitive" } },
      { sku: { contains: s, mode: "insensitive" } },
    ];
  }
  if (category) where.category = String(category);

  let data = await prisma.product.findMany({ where, orderBy: { createdAt: "desc" } });

  if (lowStock === "true") {
    data = data.filter((p) => p.stock <= p.minStock);
  }

  const total = data.length;
  const paged = data.slice(skip, skip + limit);

  res.json(paginatedResponse(paged, total, page, limit));
});

export const getProduct = asyncHandler(async (req: Request, res: Response) => {
  const product = await prisma.product.findUnique({
    where: { id: req.params.id },
    include: { stockMovements: { orderBy: { createdAt: "desc" }, take: 50 } },
  });
  if (!product) throw new ApiError(404, "Product not found");
  res.json(product);
});

export const createProduct = asyncHandler(async (req: Request, res: Response) => {
  const product = await prisma.product.create({ data: req.body });

  if (product.stock > 0) {
    await prisma.stockMovement.create({
      data: {
        productId: product.id,
        quantity: product.stock,
        movementType: "IN",
        reason: "Initial stock on product creation",
        createdById: req.user?.id,
      },
    });
  }

  res.status(201).json(product);
});

export const updateProduct = asyncHandler(async (req: Request, res: Response) => {
  const existing = await prisma.product.findUnique({ where: { id: req.params.id } });
  if (!existing) throw new ApiError(404, "Product not found");

  // Stock is not editable directly here - use the stock-movement endpoint
  // so every change is logged. Strip it if present in the payload.
  const { stock, ...rest } = req.body;
  const product = await prisma.product.update({ where: { id: req.params.id }, data: rest });
  res.json(product);
});

export const addStockMovement = asyncHandler(async (req: Request, res: Response) => {
  const { quantity, movementType, reason } = req.body;

  const product = await prisma.$transaction(async (tx) => {
    const existing = await tx.product.findUnique({ where: { id: req.params.id } });
    if (!existing) throw new ApiError(404, "Product not found");

    const newStock = movementType === "IN" ? existing.stock + quantity : existing.stock - quantity;
    if (newStock < 0) {
      throw new ApiError(400, `Insufficient stock. Current stock is ${existing.stock}, cannot remove ${quantity}`);
    }

    const updated = await tx.product.update({ where: { id: req.params.id }, data: { stock: newStock } });

    await tx.stockMovement.create({
      data: {
        productId: existing.id,
        quantity,
        movementType,
        reason,
        createdById: req.user?.id,
      },
    });

    return updated;
  });

  res.status(201).json(product);
});
