import { createRoute, OpenAPIHono, z } from "@hono/zod-openapi";

import type { Executor } from "@/infrastructure/database/client.js";
import { errorSchema } from "@/infrastructure/http/contracts.js";
import { errorResponse } from "@/infrastructure/http/error-response.js";
import type { State } from "@/infrastructure/http/state.js";
import { hashPassword } from "@/infrastructure/password.js";
import { DrizzleUserRepo } from "../repositories/user-repo.js";
import { CreateUserRequest, createUserUseCase } from "../usecases/create-user.js";
import { deleteUserUseCase } from "../usecases/delete-user.js";
import { getUserUseCase } from "../usecases/get-user.js";
import { getUsersUseCase } from "../usecases/get-users.js";
import { toUserResponse, UserResponse } from "../usecases/user-response.js";
import { UpdateUserRequest, updateUserUseCase } from "../usecases/update-user.js";

const UserIdParams = z.object({
  userId: z.uuid().openapi({ param: { name: "userId", in: "path" } }),
});

const UserData = z.object({ data: UserResponse });

export const usersRouter = new OpenAPIHono<State>({
  defaultHook: (result, ctx) => {
    if (!result.success) {
      return ctx.json({ error: { code: "VALIDATION_ERROR", message: "Invalid request" } }, 400);
    }
  },
});

usersRouter.openapi(
  createRoute({
    method: "get",
    path: "/",
    operationId: "getUsers",
    tags: ["Users"],
    summary: "List users",
    responses: {
      200: {
        description: "Users",
        content: { "application/json": { schema: z.object({ data: z.array(UserResponse) }) } },
      },
    },
  }),
  async (ctx) => {
    const allUsers = await getUsersUseCase(userDeps(ctx.get("db")));
    return ctx.json({ data: allUsers.map(toUserResponse) }, 200);
  },
);

usersRouter.openapi(
  createRoute({
    method: "get",
    path: "/{userId}",
    operationId: "getUsersUserId",
    tags: ["Users"],
    summary: "Get a user",
    request: { params: UserIdParams },
    responses: {
      200: { description: "User", content: { "application/json": { schema: UserData } } },
      400: {
        description: "Invalid user ID",
        content: { "application/json": { schema: errorSchema } },
      },
      404: {
        description: "User not found",
        content: { "application/json": { schema: errorSchema } },
      },
    },
  }),
  async (ctx) => {
    const { userId } = ctx.req.valid("param");
    const result = await getUserUseCase(userId, userDeps(ctx.get("db")));
    if (result.isErr()) {
      const { body, status } = errorResponse(result.unwrapErr());
      return ctx.json(body, status);
    }
    return ctx.json({ data: toUserResponse(result.unwrap()) }, 200);
  },
);

usersRouter.openapi(
  createRoute({
    method: "post",
    path: "/",
    operationId: "postUsers",
    tags: ["Users"],
    summary: "Create a user",
    request: {
      body: { required: true, content: { "application/json": { schema: CreateUserRequest } } },
    },
    responses: {
      201: { description: "User created", content: { "application/json": { schema: UserData } } },
      400: {
        description: "Invalid request body",
        content: { "application/json": { schema: errorSchema } },
      },
      409: {
        description: "User name already exists",
        content: { "application/json": { schema: errorSchema } },
      },
    },
  }),
  async (ctx) => {
    const result = await createUserUseCase(ctx.req.valid("json"), userDeps(ctx.get("db")));
    if (result.isErr()) {
      const { body, status } = errorResponse(result.unwrapErr());
      return ctx.json(body, status);
    }
    return ctx.json({ data: toUserResponse(result.unwrap()) }, 201);
  },
);

usersRouter.openapi(
  createRoute({
    method: "patch",
    path: "/{userId}",
    operationId: "patchUsersUserId",
    tags: ["Users"],
    summary: "Update a user",
    request: {
      params: UserIdParams,
      body: { required: true, content: { "application/json": { schema: UpdateUserRequest } } },
    },
    responses: {
      200: { description: "User updated", content: { "application/json": { schema: UserData } } },
      400: {
        description: "Invalid request",
        content: { "application/json": { schema: errorSchema } },
      },
      403: {
        description: "The super admin can't be edited",
        content: { "application/json": { schema: errorSchema } },
      },
      404: {
        description: "User not found",
        content: { "application/json": { schema: errorSchema } },
      },
      409: {
        description: "User name already exists, or you tried to change your own role",
        content: { "application/json": { schema: errorSchema } },
      },
    },
  }),
  async (ctx) => {
    const { userId } = ctx.req.valid("param");
    const result = await updateUserUseCase(
      userId,
      ctx.req.valid("json"),
      { userId: ctx.get("userId"), sessionId: ctx.get("sessionId") },
      userDeps(ctx.get("db")),
    );
    if (result.isErr()) {
      const { body, status } = errorResponse(result.unwrapErr());
      return ctx.json(body, status);
    }
    return ctx.json({ data: toUserResponse(result.unwrap()) }, 200);
  },
);

usersRouter.openapi(
  createRoute({
    method: "delete",
    path: "/{userId}",
    operationId: "deleteUsersUserId",
    tags: ["Users"],
    summary: "Delete a user who took or delivered no orders",
    request: { params: UserIdParams },
    responses: {
      200: { description: "User deleted", content: { "application/json": { schema: UserData } } },
      400: {
        description: "Invalid user ID",
        content: { "application/json": { schema: errorSchema } },
      },
      403: {
        description: "The super admin can't be deleted",
        content: { "application/json": { schema: errorSchema } },
      },
      404: {
        description: "User not found",
        content: { "application/json": { schema: errorSchema } },
      },
      409: {
        description: "User took or delivered orders, or it's your own user",
        content: { "application/json": { schema: errorSchema } },
      },
    },
  }),
  async (ctx) => {
    const { userId } = ctx.req.valid("param");
    const result = await deleteUserUseCase(userId, ctx.get("userId"), userDeps(ctx.get("db")));
    if (result.isErr()) {
      const { body, status } = errorResponse(result.unwrapErr());
      return ctx.json(body, status);
    }
    return ctx.json({ data: toUserResponse(result.unwrap()) }, 200);
  },
);

function userDeps(db: Executor) {
  return { userRepo: new DrizzleUserRepo(db), hashPassword };
}
