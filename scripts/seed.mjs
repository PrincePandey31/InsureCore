import { PrismaClient } from "@prisma/client";
const db = new PrismaClient();
try {
  await db.$transaction(async (tx) => {
    for (const [code, name, limit, deductible] of [
      ["AUTO", "Motor protection", 500000, 5000],
      ["HOME", "Home protection", 2000000, 10000],
      ["TRIP", "Travel protection", 100000, 1000],
    ]) {
      await tx.products.createMany({
        data: [{ code, name }],
        skipDuplicates: true,
      });
      await tx.coverage.createMany({
        data: [
          { product: code, code: "STANDARD", limit_amount: limit, deductible },
        ],
        skipDuplicates: true,
      });
    }
  });
  console.log("Synthetic product catalogue ready");
} finally {
  await db.$disconnect();
}
