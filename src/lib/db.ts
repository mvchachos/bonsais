import { PrismaPg } from "@prisma/adapter-pg";
import { PrismaClient } from "@/generated/prisma/client";

const globalDatabase = globalThis as typeof globalThis & { bonsaisDatabase?: PrismaClient };

function createDatabase(): PrismaClient {
  const connectionString = process.env.DATABASE_URL;
  if (!connectionString) {
    throw new Error("DATABASE_URL is required");
  }

  return new PrismaClient({ adapter: new PrismaPg({ connectionString }) });
}

export const db = globalDatabase.bonsaisDatabase ?? createDatabase();

if (process.env.NODE_ENV !== "production") {
  globalDatabase.bonsaisDatabase = db;
}
