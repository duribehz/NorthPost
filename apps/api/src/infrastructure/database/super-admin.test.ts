import { describe, expect, test } from "bun:test";

import { readInitialUser } from "./super-admin.js";

const valid = {
  INITIAL_USER_FIRST_NAME: " Ana ",
  INITIAL_USER_LAST_NAME: "Ruiz",
  INITIAL_USER_USERNAME: " Ana.Ruiz ",
  INITIAL_USER_PASSWORD: "una-contraseña-larga",
};

describe("readInitialUser", () => {
  test("trims the names and lowercases the user name", () => {
    expect(readInitialUser(valid)).toEqual({
      firstName: "Ana",
      lastName: "Ruiz",
      userName: "ana.ruiz",
      password: "una-contraseña-larga",
    });
  });

  test.each([
    ["a missing first name", { INITIAL_USER_FIRST_NAME: "" }],
    ["a missing last name", { INITIAL_USER_LAST_NAME: undefined }],
    ["a short user name", { INITIAL_USER_USERNAME: "ab" }],
    ["a short password", { INITIAL_USER_PASSWORD: "corta" }],
  ])("is undefined with %s", (_, override) => {
    expect(readInitialUser({ ...valid, ...override })).toBeUndefined();
  });
});
