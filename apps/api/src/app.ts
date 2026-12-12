import { OpenAPIHono } from "@hono/zod-openapi";
import { cors } from "hono/cors";

import { authRouter } from "./modules/auth/routers/auth.js";
import { branchesRouter } from "./modules/branches/routers/branches.js";
import { itemsRouter } from "./modules/items/routers/items.js";
import { dashboardRouter } from "./modules/dashboard/routers/dashboard.js";
import { ordersRouter } from "./modules/orders/routers/orders.js";
import { usersRouter } from "./modules/users/routers/users.js";
import { authorizeRequest } from "./infrastructure/http/authorize.js";
import { authenticateRequest } from "./infrastructure/http/auth-middleware.js";
import { errorHandler } from "./infrastructure/http/error-handler.js";
import { configureOpenApi } from "./infrastructure/http/openapi.js";
import type { State } from "./infrastructure/http/state.js";
import { DB } from "./infrastructure/database/client.js";

export const app = new OpenAPIHono<State>();

app.use(
  "*",
  cors({
    origin: process.env.WEB_ORIGIN ?? "http://localhost:5173",
    credentials: true,
  }),
);
app.use("*", async (context, next) => {
  context.set("db", DB);
  await next();
});
app.use("*", authenticateRequest);
app.use("*", authorizeRequest);
app.onError(errorHandler);
app.route("/v1/auth", authRouter);
app.route("/v1/branches", branchesRouter);
app.route("/v1/items", itemsRouter);
app.route("/v1/users", usersRouter);
app.route("/v1/orders", ordersRouter);
app.route("/v1/dashboard", dashboardRouter);

configureOpenApi(app);
