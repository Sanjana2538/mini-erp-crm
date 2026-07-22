import { PrismaClient } from "@prisma/client";
import bcrypt from "bcryptjs";

const prisma = new PrismaClient();

async function main() {
  const passwordHash = await bcrypt.hash("Password@123", 10);

  const users = [
    { name: "Admin User", email: "admin@erp.test", role: "ADMIN" as const },
    { name: "Sales User", email: "sales@erp.test", role: "SALES" as const },
    { name: "Warehouse User", email: "warehouse@erp.test", role: "WAREHOUSE" as const },
    { name: "Accounts User", email: "accounts@erp.test", role: "ACCOUNTS" as const },
  ];

  for (const u of users) {
    await prisma.user.upsert({
      where: { email: u.email },
      update: {},
      create: { ...u, passwordHash },
    });
  }

  const customer = await prisma.customer.upsert({
    where: { id: "00000000-0000-0000-0000-000000000001" },
    update: {},
    create: {
      id: "00000000-0000-0000-0000-000000000001",
      name: "Ramesh Traders",
      mobile: "9876543210",
      email: "ramesh@traders.test",
      businessName: "Ramesh Traders Pvt Ltd",
      gstNumber: "27AAAAA0000A1Z5",
      customerType: "WHOLESALE",
      address: "MG Road, Hyderabad",
      status: "ACTIVE",
      notes: "Long-term wholesale buyer",
    },
  });

  const products = [
    { name: "Steel Rod 12mm", sku: "SR-12MM", category: "Steel", unitPrice: 650, stock: 500, minStock: 50 },
    { name: "Cement Bag 50kg", sku: "CM-50KG", category: "Cement", unitPrice: 380, stock: 300, minStock: 40 },
    { name: "PVC Pipe 4inch", sku: "PVC-4IN", category: "Plumbing", unitPrice: 210, stock: 150, minStock: 20 },
  ];

  for (const p of products) {
    await prisma.product.upsert({
      where: { sku: p.sku },
      update: {},
      create: p,
    });
  }

  console.log("Seed complete.");
  console.log("Demo login credentials (all use the same password):");
  console.log("  Password: Password@123");
  users.forEach((u) => console.log(`  ${u.role.padEnd(10)} -> ${u.email}`));
  console.log(`Seeded customer: ${customer.name}`);
}

main()
  .catch((e) => {
    console.error(e);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
