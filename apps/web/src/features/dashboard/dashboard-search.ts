import { fromDayString, toDayString } from "@/features/orders/orders-search";

/** Los filtros del dashboard, en la URL. Días locales "yyyy-mm-dd". */
export type DashboardSearch = {
  branch?: string;
  from?: string;
  to?: string;
  /** Periodo de la lista de producción, aparte del general. */
  pfrom?: string;
  pto?: string;
  /** Sucursal de la lista de producción, aparte del filtro general. */
  kitchen?: string;
};

/** Lo más largo que el API suma de una vez. */
export const MAX_PERIOD_DAYS = 92;

const DAY = /^\d{4}-\d{2}-\d{2}$/;

export function parseDashboardSearch(raw: Record<string, unknown>): DashboardSearch {
  const text = (value: unknown) =>
    typeof value === "string" && value.trim() ? value.trim().slice(0, 100) : undefined;
  const day = (value: unknown) =>
    typeof value === "string" && DAY.test(value) && !Number.isNaN(Date.parse(value))
      ? value
      : undefined;
  return {
    branch: text(raw.branch),
    from: day(raw.from),
    to: day(raw.to),
    pfrom: day(raw.pfrom),
    pto: day(raw.pto),
    kitchen: text(raw.kitchen),
  };
}

/** La temporada: diciembre del año en curso. */
export function defaultPeriod(today: Date) {
  const year = today.getFullYear();
  return { from: `${year}-12-01`, to: `${year}-12-31` };
}

export function periodLength(from: string, to: string) {
  return Math.round((fromDayString(to).getTime() - fromDayString(from).getTime()) / 86_400_000) + 1;
}

/** El periodo a consultar: el de la URL si es válido, si no la temporada. */
export function resolvePeriod(search: DashboardSearch, today: Date) {
  if (search.from) {
    const to = search.to && search.to >= search.from ? search.to : search.from;
    if (periodLength(search.from, to) <= MAX_PERIOD_DAYS) return { from: search.from, to };
  }
  return defaultPeriod(today);
}

/** El periodo de producción: el de la URL si es válido, si no el día de hoy. */
export function resolveProductionPeriod(search: DashboardSearch, today: Date) {
  if (search.pfrom) {
    const to = search.pto && search.pto >= search.pfrom ? search.pto : search.pfrom;
    if (periodLength(search.pfrom, to) <= MAX_PERIOD_DAYS) return { from: search.pfrom, to };
  }
  const day = toDayString(today);
  return { from: day, to: day };
}

/** "26.5%": una decimal, sin ".0", y 0% cuando no hay base. */
export function percentOf(part: number, whole: number) {
  if (whole <= 0) return "0%";
  const value = Math.round((part / whole) * 1000) / 10;
  return `${value}%`;
}
