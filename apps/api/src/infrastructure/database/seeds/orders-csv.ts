import { lineTotal, type PaymentMethod } from "@/modules/orders/entities/order.js";

// Reads the "Pedidos Navidad" spreadsheet exported as CSV: one row per order, a pair of columns
// (kilos, amount) per dish, then total, 50%, advance paid, method, rest and branch. The header
// of each amount column is the dish's price per kilo.

export type SeedOrder = {
  /** The row's number in the spreadsheet (first column). */
  row: string;
  customerName: string;
  customerPhone: string | null;
  branchName: string;
  deliveryDate: Date;
  notes: string | null;
  delivered: boolean;
  /** Quantity in thousandths of a kilo; the price comes from the menu. */
  items: { name: string; quantity: number }[];
  /** Amounts in integer cents. */
  payments: { method: PaymentMethod; amount: number }[];
};

export type SkippedRow = { row: string; name: string; reason: string };

/** The menu as it is in the database: name and price per kilo in cents. */
export type MenuItem = { name: string; price: number };

/** Spreadsheet dish → menu name in the database. */
export const DISH_NAMES: Record<string, string> = {
  bacalao: "BACALAO",
  romeritos: "ROMERITOS",
  "tortitas camaron": "TORTITAS DE CAMARÓN",
  "pechugas rellenas": "PECHUGAS RELLENAS DE JAMÓN Y QUESO EN SALSA CREMOSA DE UVAS",
  "pechugas oporto": "PECHUGA EN SALSA DE VINO OPORTO",
  "lomo pistaches": "LOMO EN COSTRA DE PISTACHES",
  "lomo mechado": "LOMO DE CERDO MECHADO",
  lasana: "LASAÑA DE RES",
  canelones: "CANELONES DE PAVO CON AVELLANAS GRATINADOS",
  "pure de papa": "PURE DE PAPA",
  "ensalada manzana": "ENSALADA DE MANZANAS",
  "ensalada de uvas": "ENSALADA DE UVAS",
  "relleno de pavo": "RELLENO DE PAVO",
};

/** The branches as they are called in the app. */
export const BRANCH_NAMES: Record<string, string> = {
  zibata: "Zibatá",
  refugio: "Refugio",
  zakia: "Zakia",
};

/** Where an order without a branch goes. */
export const DEFAULT_BRANCH = "Zibatá";
/** The delivery day when the spreadsheet has none. */
export const DEFAULT_DAY = "2026-12-24";
/** The pickup time when the spreadsheet has none. */
export const DEFAULT_TIME = "12:00";
/** Mexico City has no daylight saving time since 2022. */
const UTC_OFFSET = "-06:00";

const FIRST_DISH_COLUMN = 5;

/** Lowercase, without accents or extra spaces: to compare what people typed. */
export function normalize(text: string) {
  return text
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .toLowerCase()
    .replace(/\s+/g, " ")
    .trim();
}

/** A CSV with quoted cells (Google Sheets' export). */
export function parseCsv(text: string): string[][] {
  const rows: string[][] = [];
  let row: string[] = [];
  let cell = "";
  let quoted = false;
  for (let index = 0; index < text.length; index += 1) {
    const char = text[index];
    if (quoted) {
      if (char === '"' && text[index + 1] === '"') {
        cell += '"';
        index += 1;
      } else if (char === '"') quoted = false;
      else cell += char;
    } else if (char === '"') quoted = true;
    else if (char === ",") {
      row.push(cell);
      cell = "";
    } else if (char === "\n" || char === "\r") {
      if (char === "\r" && text[index + 1] === "\n") index += 1;
      row.push(cell);
      rows.push(row);
      row = [];
      cell = "";
    } else cell += char;
  }
  if (cell || row.length) {
    row.push(cell);
    rows.push(row);
  }
  return rows;
}

/** "2,5" → 2.5; empty → undefined. */
function number(value: string | undefined) {
  const text = value?.trim().replace(/\$/g, "");
  if (!text) return undefined;
  const parsed = Number(text.replace(",", "."));
  if (Number.isNaN(parsed)) throw new Error(`"${value}" is not a number`);
  return parsed;
}

const cents = (pesos: number) => Math.round(pesos * 100);
const money = (amount: number) =>
  `$${(amount / 100).toLocaleString("en-US", { minimumFractionDigits: 0, maximumFractionDigits: 2 })}`;

/** "12/12/26" → "2026-12-12". */
export function parseDay(value: string) {
  const match = value.trim().match(/^(\d{1,2})\/(\d{1,2})\/(\d{2}|\d{4})$/);
  if (!match) return undefined;
  const [, day, month, year] = match;
  const fullYear = year!.length === 2 ? `20${year}` : year!;
  return `${fullYear}-${month!.padStart(2, "0")}-${day!.padStart(2, "0")}`;
}

/** "7:00 pm" → "19:00", "12 pm" → "12:00"; a range like "3-4 pm" starts at its first hour. */
export function parseTime(value: string) {
  const match = normalize(value).match(
    /^(\d{1,2})(?::(\d{2}))?(?:\s*-\s*\d{1,2}(?::\d{2})?)?\s*(am|pm)$/,
  );
  if (!match) return undefined;
  const [, rawHour, minutes = "00", period] = match;
  let hour = Number(rawHour) % 12;
  if (period === "pm") hour += 12;
  return `${String(hour).padStart(2, "0")}:${minutes}`;
}

function paymentMethod(value: string): PaymentMethod {
  const text = normalize(value);
  if (text.startsWith("tarjeta")) return "credit_card";
  if (text.startsWith("efectivo")) return "cash";
  // Also when it says nothing: those were transfers.
  return "transfer";
}

export function parseOrdersCsv(
  text: string,
  menu: MenuItem[],
): { orders: SeedOrder[]; skipped: SkippedRow[] } {
  const [header, ...rows] = parseCsv(text);
  if (!header) throw new Error("The CSV is empty");

  const totalColumn = header.findIndex((cell) => normalize(cell) === "total");
  if (totalColumn < 0) throw new Error('The CSV has no "Total" column');
  const [paidColumn, methodColumn, restColumn, branchColumn] = [
    totalColumn + 2,
    totalColumn + 3,
    totalColumn + 4,
    totalColumn + 5,
  ];

  // Each dish: its kilos column and the menu item it is.
  const menuByName = new Map(menu.map((item) => [item.name, item]));
  const dishes: { column: number; label: string; item: MenuItem }[] = [];
  for (let column = FIRST_DISH_COLUMN; column < totalColumn; column += 2) {
    const label = header[column]!.trim();
    const name = DISH_NAMES[normalize(label)];
    const item = name ? menuByName.get(name) : undefined;
    if (!item) throw new Error(`The dish "${label}" isn't in the menu`);
    const sheetPrice = cents(number(header[column + 1]) ?? Number.NaN);
    if (sheetPrice !== item.price) {
      throw new Error(
        `"${label}" costs ${money(sheetPrice)} in the CSV and ${money(item.price)} in the menu`,
      );
    }
    dishes.push({ column, label, item });
  }

  // "Nancy Garcia 1" and "Nancy Garcia 2" are two orders of the same person.
  const numbered = (name: string) => name.trim().match(/^(.*\S)\s+(\d+)$/);
  const baseNames = rows.map((row) => numbered(row[1] ?? "")?.[1] ?? row[1]?.trim() ?? "");
  const repeated = (base: string) => baseNames.filter((name) => name === base).length;

  const orders: SeedOrder[] = [];
  const skipped: SkippedRow[] = [];

  rows.forEach((row, index) => {
    const rowNumber = row[0]?.trim() ?? "";
    const rawName = row[1]?.trim() ?? "";
    // The totals row has no name.
    if (!rawName) return;
    const skip = (reason: string) => skipped.push({ row: rowNumber, name: rawName, reason });
    const notes: string[] = [];

    let customerName = rawName;
    const numberedName = numbered(rawName);
    if (numberedName && repeated(numberedName[1]!) > 1) {
      customerName = numberedName[1]!;
      notes.push(`Pedido ${numberedName[2]} de ${repeated(numberedName[1]!)}`);
    }

    const items: SeedOrder["items"] = [];
    let subtotal = 0;
    for (const dish of dishes) {
      const kilos = number(row[dish.column]);
      if (kilos === undefined || kilos === 0) continue;
      const quantity = Math.round(kilos * 1000);
      const total = lineTotal(quantity, dish.item.price);
      const sheetAmount = number(row[dish.column + 1]);
      if (sheetAmount !== undefined && cents(sheetAmount) !== total) {
        return skip(
          `${dish.label}: ${kilos} kg × ${money(dish.item.price)} = ${money(total)}, pero el Excel dice ${money(cents(sheetAmount))}`,
        );
      }
      items.push({ name: dish.item.name, quantity });
      subtotal += total;
    }
    if (items.length === 0) return skip("No tiene platillos");

    const sheetTotal = number(row[totalColumn]);
    if (sheetTotal !== undefined && cents(sheetTotal) !== subtotal) {
      notes.push(
        `En el Excel el total es ${money(cents(sheetTotal))}; los platillos suman ${money(subtotal)} (${money(cents(sheetTotal) - subtotal)} no incluidos)`,
      );
    }

    const branchText = row[branchColumn]?.trim() ?? "";
    let branchName = BRANCH_NAMES[normalize(branchText)];
    if (!branchText) {
      branchName = DEFAULT_BRANCH;
      notes.push("Sin sucursal en el Excel");
    } else if (!branchName) {
      return skip(`No conocemos la sucursal "${branchText}"`);
    }

    const dayText = row[3]?.trim() ?? "";
    let day = parseDay(dayText);
    if (!dayText) {
      day = DEFAULT_DAY;
      notes.push("Sin fecha en el Excel");
    } else if (!day) {
      return skip(`No entendemos la fecha "${dayText}"`);
    }
    const timeText = row[4]?.trim() ?? "";
    let time = parseTime(timeText);
    if (!timeText) {
      time = DEFAULT_TIME;
      notes.push("Sin hora en el Excel");
    } else if (!time) {
      return skip(`No entendemos el horario "${timeText}"`);
    } else if (timeText.includes("-")) {
      notes.push(`Horario: ${timeText}`);
    }

    // After the branch: free notes ("Envio a domicilio", "Rebanado"), "Entregado" and, once,
    // how the rest was paid.
    const extras = row
      .slice(branchColumn + 1)
      .map((cell) => cell.trim())
      .filter((cell) => cell && cell !== "/");
    const delivered = extras.some((cell) => normalize(cell) === "entregado");
    const methodNote = extras.find((cell) =>
      /^(transferencia|tarjeta|efectivo)\b/.test(normalize(cell)),
    );
    notes.push(...extras.filter((cell) => normalize(cell) !== "entregado" && cell !== methodNote));

    const payments: SeedOrder["payments"] = [];
    const paid = number(row[paidColumn]);
    if (paid !== undefined && paid > 0) {
      payments.push({ method: paymentMethod(row[methodColumn] ?? ""), amount: cents(paid) });
      // "Restante 0" with less paid: the rest was paid too ("Transferencia y tarjeta").
      const rest = number(row[restColumn]);
      const left = subtotal - cents(paid);
      if (rest === 0 && left > 0) {
        payments.push({
          method:
            methodNote && normalize(methodNote).includes("tarjeta")
              ? "credit_card"
              : payments[0]!.method,
          amount: left,
        });
      }
    }
    if (payments.reduce((sum, payment) => sum + payment.amount, 0) > subtotal) {
      return skip("Lo pagado es más que el total");
    }

    orders.push({
      row: rowNumber || String(index + 1),
      customerName,
      customerPhone: row[2]?.replace(/\D/g, "") || null,
      branchName: branchName!,
      deliveryDate: new Date(`${day}T${time}:00${UTC_OFFSET}`),
      notes: notes.length ? notes.join(" · ") : null,
      delivered,
      items,
      payments,
    });
  });

  return { orders, skipped };
}
