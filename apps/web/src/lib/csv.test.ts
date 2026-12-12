import { expect, test } from "bun:test";

import { toCsv } from "./csv";

test("writes CSV that Excel reads with accents and commas", () => {
  expect(
    toCsv([
      ["Platillo", "Kilos"],
      ['Bacalao, "especial"', 2.5],
    ]),
  ).toBe('﻿Platillo,Kilos\r\n"Bacalao, ""especial""",2.5\r\n');
});
