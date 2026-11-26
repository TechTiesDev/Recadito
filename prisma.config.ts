import { defineConfig, env } from "prisma/config";
import dotenv from "dotenv";

// Load from .env.local first, then fallback to .env
dotenv.config({ path: ".env.local" });
dotenv.config();

export default defineConfig({
  schema: "prisma/schema.prisma",
  datasource: {
    url: env("DATABASE_URL"),
  },
});
