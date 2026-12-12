import type { CreateUserRole, UserRole } from "@/api/generated/models";

export const ROLE_LABELS: Record<UserRole, string> = {
  super_admin: "Super admin",
  admin: "Administrador",
  seller: "Vendedor",
};

/** Lo que cada rol que se puede asignar permite hacer. */
export const ROLE_DESCRIPTIONS: Record<CreateUserRole, string> = {
  admin: "Acceso completo: pedidos, menú, sucursales y usuarios.",
  seller: "Solo puede ver, capturar y editar pedidos.",
};

/** El super admin se crea al arrancar el servidor; desde la app solo se asignan estos. */
export const ASSIGNABLE_ROLES: CreateUserRole[] = ["admin", "seller"];

/** Las secciones a las que entra un vendedor. Admin y super admin entran a todas. */
const SELLER_SECTIONS = ["/orders"];

export function canAccessPath(role: UserRole, pathname: string) {
  if (role !== "seller") return true;
  return SELLER_SECTIONS.some(
    (section) => pathname === section || pathname.startsWith(`${section}/`),
  );
}

/** A dónde llega cada rol al iniciar sesión o al abrir una sección que no le toca. */
export function homePath(role: UserRole) {
  return role === "seller" ? "/orders" : "/";
}
