import { expect, spyOn, test } from "bun:test";
import { Hono } from "hono";

import { errorHandler } from "./error-handler.js";

test("turns an unexpected thrown error into a generic 500", async () => {
  const logged = spyOn(console, "error").mockImplementation(() => {});
  const app = new Hono();
  app.onError(errorHandler);
  app.get("/boom", () => {
    throw new Error("database exploded");
  });

  const response = await app.request("/boom");

  expect(response.status).toBe(500);
  expect(await response.json()).toEqual({
    error: { code: "INTERNAL_SERVER_ERROR", message: "An unexpected error occurred" },
  });
  expect(logged).toHaveBeenCalledTimes(1);
  logged.mockRestore();
});
