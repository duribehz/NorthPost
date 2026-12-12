import { z } from "@hono/zod-openapi";

export const errorSchema = z
  .object({
    error: z.object({
      code: z.string(),
      message: z.string(),
    }),
  })
  .openapi("ApiError");

export const storedQuantitySchema = z
  .number()
  .int()
  .safe()
  .nonnegative()
  .describe(
    "Stored quantity as a nonnegative integer in thousandths of the base unit (1000 = 1 unit).",
  );

export const moneyCentsSchema = z
  .number()
  .int()
  .safe()
  .nonnegative()
  .describe("Money amount in integer cents.");
