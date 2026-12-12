import { createRoute, OpenAPIHono, z } from "@hono/zod-openapi";

import { createSelectSchema } from "drizzle-zod";

import type { Executor } from "@/infrastructure/database/client.js";
import { branches } from "@/infrastructure/database/schema/branches.js";
import { errorSchema } from "@/infrastructure/http/contracts.js";
import { errorResponse } from "@/infrastructure/http/error-response.js";
import type { State } from "@/infrastructure/http/state.js";
import { DrizzleBranchRepo } from "../repositories/branch-repo.js";
import { CreateBranchRequest, createBranchUseCase } from "../usecases/create-branch.js";
import { deleteBranchUseCase } from "../usecases/delete-branch.js";
import { getBranchUseCase } from "../usecases/get-branch.js";
import { getBranchesUseCase } from "../usecases/get-branches.js";
import { UpdateBranchRequest, updateBranchUseCase } from "../usecases/update-branch.js";

const BranchResponse = createSelectSchema(branches).openapi("Branch");

const BranchIdParams = z.object({
  branchId: z.uuid().openapi({ param: { name: "branchId", in: "path" } }),
});

const BranchData = z.object({ data: BranchResponse });

export const branchesRouter = new OpenAPIHono<State>({
  defaultHook: (result, ctx) => {
    if (!result.success) {
      return ctx.json({ error: { code: "VALIDATION_ERROR", message: "Invalid request" } }, 400);
    }
  },
});

branchesRouter.openapi(
  createRoute({
    method: "get",
    path: "/",
    operationId: "getBranches",
    tags: ["Branches"],
    summary: "List branches",
    responses: {
      200: {
        description: "Branches",
        content: { "application/json": { schema: z.object({ data: z.array(BranchResponse) }) } },
      },
    },
  }),
  async (ctx) => {
    const allBranches = await getBranchesUseCase(branchDeps(ctx.get("db")));
    return ctx.json({ data: allBranches }, 200);
  },
);

branchesRouter.openapi(
  createRoute({
    method: "get",
    path: "/{branchId}",
    operationId: "getBranchesBranchId",
    tags: ["Branches"],
    summary: "Get a branch",
    request: { params: BranchIdParams },
    responses: {
      200: { description: "Branch", content: { "application/json": { schema: BranchData } } },
      400: {
        description: "Invalid branch ID",
        content: { "application/json": { schema: errorSchema } },
      },
      404: {
        description: "Branch not found",
        content: { "application/json": { schema: errorSchema } },
      },
    },
  }),
  async (ctx) => {
    const { branchId } = ctx.req.valid("param");
    const result = await getBranchUseCase(branchId, branchDeps(ctx.get("db")));
    if (result.isErr()) {
      const { body, status } = errorResponse(result.unwrapErr());
      return ctx.json(body, status);
    }
    return ctx.json({ data: result.unwrap() }, 200);
  },
);

branchesRouter.openapi(
  createRoute({
    method: "post",
    path: "/",
    operationId: "postBranches",
    tags: ["Branches"],
    summary: "Create a branch",
    request: {
      body: { required: true, content: { "application/json": { schema: CreateBranchRequest } } },
    },
    responses: {
      201: {
        description: "Branch created",
        content: { "application/json": { schema: BranchData } },
      },
      400: {
        description: "Invalid request body",
        content: { "application/json": { schema: errorSchema } },
      },
      409: {
        description: "Branch name already exists",
        content: { "application/json": { schema: errorSchema } },
      },
    },
  }),
  async (ctx) => {
    const result = await createBranchUseCase(ctx.req.valid("json"), branchDeps(ctx.get("db")));
    if (result.isErr()) {
      const { body, status } = errorResponse(result.unwrapErr());
      return ctx.json(body, status);
    }
    return ctx.json({ data: result.unwrap() }, 201);
  },
);

branchesRouter.openapi(
  createRoute({
    method: "patch",
    path: "/{branchId}",
    operationId: "patchBranchesBranchId",
    tags: ["Branches"],
    summary: "Rename a branch",
    request: {
      params: BranchIdParams,
      body: { required: true, content: { "application/json": { schema: UpdateBranchRequest } } },
    },
    responses: {
      200: {
        description: "Branch updated",
        content: { "application/json": { schema: BranchData } },
      },
      400: {
        description: "Invalid request",
        content: { "application/json": { schema: errorSchema } },
      },
      404: {
        description: "Branch not found",
        content: { "application/json": { schema: errorSchema } },
      },
      409: {
        description: "Branch name already exists",
        content: { "application/json": { schema: errorSchema } },
      },
    },
  }),
  async (ctx) => {
    const { branchId } = ctx.req.valid("param");
    const result = await updateBranchUseCase(
      branchId,
      ctx.req.valid("json"),
      branchDeps(ctx.get("db")),
    );
    if (result.isErr()) {
      const { body, status } = errorResponse(result.unwrapErr());
      return ctx.json(body, status);
    }
    return ctx.json({ data: result.unwrap() }, 200);
  },
);

branchesRouter.openapi(
  createRoute({
    method: "delete",
    path: "/{branchId}",
    operationId: "deleteBranchesBranchId",
    tags: ["Branches"],
    summary: "Delete a branch that has no orders",
    request: { params: BranchIdParams },
    responses: {
      200: {
        description: "Branch deleted",
        content: { "application/json": { schema: BranchData } },
      },
      400: {
        description: "Invalid branch ID",
        content: { "application/json": { schema: errorSchema } },
      },
      404: {
        description: "Branch not found",
        content: { "application/json": { schema: errorSchema } },
      },
      409: {
        description: "Branch has one or more orders",
        content: { "application/json": { schema: errorSchema } },
      },
    },
  }),
  async (ctx) => {
    const { branchId } = ctx.req.valid("param");
    const result = await deleteBranchUseCase(branchId, branchDeps(ctx.get("db")));
    if (result.isErr()) {
      const { body, status } = errorResponse(result.unwrapErr());
      return ctx.json(body, status);
    }
    return ctx.json({ data: result.unwrap() }, 200);
  },
);

function branchDeps(db: Executor) {
  return { branchRepo: new DrizzleBranchRepo(db) };
}
