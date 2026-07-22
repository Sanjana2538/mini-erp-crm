import { Request, Response } from "express";
import { prisma } from "../config/db";
import { asyncHandler } from "../utils/asyncHandler";
import { ApiError } from "../utils/ApiError";
import { getPagination, paginatedResponse } from "../utils/pagination";
import { Prisma } from "@prisma/client";

export const listCustomers = asyncHandler(async (req: Request, res: Response) => {
  const { page, limit, skip } = getPagination(req);
  const { search, status, customerType } = req.query;

  const where: Prisma.CustomerWhereInput = {};

  if (search) {
    const s = String(search);
    where.OR = [
      { name: { contains: s, mode: "insensitive" } },
      { mobile: { contains: s, mode: "insensitive" } },
      { businessName: { contains: s, mode: "insensitive" } },
      { email: { contains: s, mode: "insensitive" } },
    ];
  }
  if (status) where.status = String(status) as Prisma.EnumCustomerStatusFilter["equals"];
  if (customerType) where.customerType = String(customerType) as Prisma.EnumCustomerTypeFilter["equals"];

  const [data, total] = await Promise.all([
    prisma.customer.findMany({ where, skip, take: limit, orderBy: { createdAt: "desc" } }),
    prisma.customer.count({ where }),
  ]);

  res.json(paginatedResponse(data, total, page, limit));
});

export const getCustomer = asyncHandler(async (req: Request, res: Response) => {
  const customer = await prisma.customer.findUnique({
    where: { id: req.params.id },
    include: {
      followUps: { orderBy: { followUpAt: "desc" } },
      challans: { orderBy: { createdAt: "desc" }, take: 10 },
    },
  });
  if (!customer) throw new ApiError(404, "Customer not found");
  res.json(customer);
});

export const createCustomer = asyncHandler(async (req: Request, res: Response) => {
  const customer = await prisma.customer.create({ data: req.body });
  res.status(201).json(customer);
});

export const updateCustomer = asyncHandler(async (req: Request, res: Response) => {
  const existing = await prisma.customer.findUnique({ where: { id: req.params.id } });
  if (!existing) throw new ApiError(404, "Customer not found");

  const customer = await prisma.customer.update({ where: { id: req.params.id }, data: req.body });
  res.json(customer);
});

export const addFollowUp = asyncHandler(async (req: Request, res: Response) => {
  const customer = await prisma.customer.findUnique({ where: { id: req.params.id } });
  if (!customer) throw new ApiError(404, "Customer not found");

  const { note, followUpAt } = req.body;
  const followUp = await prisma.followUp.create({
    data: {
      customerId: customer.id,
      note,
      followUpAt: followUpAt ? new Date(followUpAt) : new Date(),
      createdById: req.user?.id,
    },
  });

  // Keep the customer's headline follow-up date in sync
  await prisma.customer.update({
    where: { id: customer.id },
    data: { followUpDate: followUp.followUpAt },
  });

  res.status(201).json(followUp);
});
