import { describe, expect, test } from "bun:test";

import { parseCsv, parseDay, parseOrdersCsv, parseTime, type MenuItem } from "./orders-csv.js";

const menu: MenuItem[] = [
  { name: "BACALAO", price: 113500 },
  { name: "ROMERITOS", price: 89500 },
  { name: "TORTITAS DE CAMARÓN", price: 4500 },
];

// Mismo formato que la hoja, con datos inventados.
const header =
  ",Nombre,Telefono,Fecha,Horario,Bacalao,1135,Romeritos ,895,Tortitas camarón,45,Total ,50%,Anticipo pagado,Método,Restante,Sucursal,,";
const csv = (...rows: string[]) => [header, ...rows].join("\n");

test("reads quoted cells with commas", () => {
  expect(parseCsv('a,"2,5",b\n"di ""hola""",,')).toEqual([
    ["a", "2,5", "b"],
    ['di "hola"', "", ""],
  ]);
});

test("reads days and times as people typed them", () => {
  expect(parseDay("6/12/26")).toBe("2026-12-06");
  expect(parseDay("24/12/2026")).toBe("2026-12-24");
  expect(parseDay("mañana")).toBeUndefined();
  expect(parseTime("7:00 pm")).toBe("19:00");
  expect(parseTime("12 pm")).toBe("12:00");
  expect(parseTime("11:00 am")).toBe("11:00");
  expect(parseTime("4:30 PM")).toBe("16:30");
  expect(parseTime("3-4 pm")).toBe("15:00");
  expect(parseTime("tarde")).toBeUndefined();
});

describe("parseOrdersCsv", () => {
  test("turns a row into an order with kilos, payments and the pickup time in Mexico City", () => {
    const { orders, skipped } = parseOrdersCsv(
      csv(
        '1,Ana Prueba ,55 1234 5678,24/12/26,5:00 pm,"2,5","2837,5",,,8,360,"3197,5",,1000,transferencia,"2197,5",Zibatá,Rebanado,',
      ),
      menu,
    );
    expect(skipped).toEqual([]);
    expect(orders).toEqual([
      {
        row: "1",
        customerName: "Ana Prueba",
        customerPhone: "5512345678",
        branchName: "Zibatá",
        deliveryDate: new Date("2026-12-24T23:00:00.000Z"),
        notes: "Rebanado",
        delivered: false,
        items: [
          { name: "BACALAO", quantity: 2500 },
          { name: "TORTITAS DE CAMARÓN", quantity: 8000 },
        ],
        payments: [{ method: "transfer", amount: 100000 }],
      },
    ]);
  });

  test("fills what is missing and says so in the notes", () => {
    const { orders } = parseOrdersCsv(
      csv(
        ",Sin Datos,,,,1,1135,,,,,1135,,,,,,,",
        "2,Rango,,20/12/26,3-4 pm,,,1,895,,,895,,,,,zibata,,",
      ),
      menu,
    );
    expect(orders[0]).toMatchObject({
      branchName: "Zibatá",
      deliveryDate: new Date("2026-12-24T18:00:00.000Z"),
      notes: "Sin sucursal en el Excel · Sin fecha en el Excel · Sin hora en el Excel",
    });
    expect(orders[1]).toMatchObject({
      deliveryDate: new Date("2026-12-20T21:00:00.000Z"),
      notes: "Horario: 3-4 pm",
    });
  });

  test("leaves out rows whose amounts don't match the kilos, and rows without dishes", () => {
    const { orders, skipped } = parseOrdersCsv(
      csv(
        '1,No Cuadra,,24/12/26,1 pm,"2,5",1135,,,,,1135,,,,,Refugio,,',
        "2,Sin Platillos,,,,,,,,,,0,,,,,,,",
        ",,,,,10,,,,,,99999,,,,,,,",
      ),
      menu,
    );
    expect(orders).toEqual([]);
    expect(skipped.map((row) => [row.name, row.reason])).toEqual([
      ["No Cuadra", "Bacalao: 2.5 kg × $1,135 = $2,837.5, pero el Excel dice $1,135"],
      ["Sin Platillos", "No tiene platillos"],
    ]);
  });

  test("keeps the dishes' total and notes the difference with the spreadsheet", () => {
    const { orders } = parseOrdersCsv(
      csv("1,Envio,,24/12/26,1 pm,1,1135,,,,,1315,,,,,Zakia,Envio a domicilio,"),
      menu,
    );
    expect(orders[0]!.notes).toBe(
      "En el Excel el total es $1,315; los platillos suman $1,135 ($180 no incluidos) · Envio a domicilio",
    );
  });

  test("numbered orders of one person keep the name and say which one they are", () => {
    const { orders } = parseOrdersCsv(
      csv(
        "1,Nancy Prueba 1,,24/12/26,2 pm,1,1135,,,,,1135,,500,,,Refugio,,",
        "2,Nancy Prueba 2,,24/12/26,2 pm,,,1,895,,,895,,,,,Refugio,,",
      ),
      menu,
    );
    expect(orders.map((order) => [order.customerName, order.notes])).toEqual([
      ["Nancy Prueba", "Pedido 1 de 2"],
      ["Nancy Prueba", "Pedido 2 de 2"],
    ]);
  });

  test("an order with nothing left to pay and 'Entregado' was paid in full and delivered", () => {
    const { orders } = parseOrdersCsv(
      csv(
        '1,Pagado,,10/12/26,4:00 pm,,,1,895,,,895,"447,5","447,5",Transferencia,0,zibata,Transferencia y tarjeta,Entregado',
      ),
      menu,
    );
    expect(orders[0]).toMatchObject({
      delivered: true,
      notes: null,
      payments: [
        { method: "transfer", amount: 44750 },
        { method: "credit_card", amount: 44750 },
      ],
    });
  });

  test("card means credit card, and no method means transfer", () => {
    const { orders, skipped } = parseOrdersCsv(
      csv(
        "1,Tarjeta,,24/12/26,1 pm,1,1135,,,,,1135,,568,Tarjeta,567,Refugio,,",
        "2,Sin Metodo,,24/12/26,1 pm,1,1135,,,,,1135,,3000,,,Refugio,,",
      ),
      menu,
    );
    expect(orders[0]!.payments).toEqual([{ method: "credit_card", amount: 56800 }]);
    // Más pagado que el total: no se carga.
    expect(skipped).toEqual([
      { row: "2", name: "Sin Metodo", reason: "Lo pagado es más que el total" },
    ]);
  });

  test("refuses a CSV whose prices don't match the menu", () => {
    expect(() => parseOrdersCsv(header.replace("1135", "1200"), menu)).toThrow(
      '"Bacalao" costs $1,200 in the CSV and $1,135 in the menu',
    );
  });
});
