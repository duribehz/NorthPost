import type { ComponentType } from "react";
import { Link, Navigate, Outlet, useLocation, useNavigate } from "@tanstack/react-router";
import { ClipboardList, LayoutDashboard, LogOut, Store, Users, Utensils } from "lucide-react";

import { useGetAuthMe, usePostAuthLogout } from "@/api/generated/authentication/authentication";
import type { User, UserRole } from "@/api/generated/models";
import { ApiError } from "@/api/http-client";
import { AppLogo } from "@/components/app-logo";
import { Avatar, AvatarFallback } from "@/components/ui/avatar";
import { Button } from "@/components/ui/button";
import {
  Sidebar,
  SidebarContent,
  SidebarFooter,
  SidebarGroup,
  SidebarGroupContent,
  SidebarGroupLabel,
  SidebarHeader,
  SidebarInset,
  SidebarMenu,
  SidebarMenuButton,
  SidebarMenuItem,
  SidebarProvider,
  SidebarRail,
  SidebarTrigger,
  useSidebar,
} from "@/components/ui/sidebar";
import { Spinner } from "@/components/ui/spinner";
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip";
import { canAccessPath, homePath, ROLE_LABELS } from "@/features/auth/roles";

type NavigationItem = {
  label: string;
  icon: ComponentType;
  path: "/" | "/orders" | "/menu" | "/branches" | "/users";
};

const navigationItems: NavigationItem[] = [
  { label: "Dashboard", icon: LayoutDashboard, path: "/" },
  { label: "Pedidos", icon: ClipboardList, path: "/orders" },
  { label: "Menú", icon: Utensils, path: "/menu" },
  { label: "Sucursales", icon: Store, path: "/branches" },
  { label: "Usuarios", icon: Users, path: "/users" },
];

/** Cada rol ve solo las secciones a las que puede entrar. */
function navigationFor(role: UserRole) {
  return navigationItems.filter((item) => canAccessPath(role, item.path));
}

export function AppShell() {
  const { pathname } = useLocation();
  const navigate = useNavigate();
  const isLoginPage = pathname === "/login";
  const currentUserQuery = useGetAuthMe<ApiError>({
    swr: { enabled: !isLoginPage, shouldRetryOnError: false },
  });
  const logout = usePostAuthLogout();
  const currentUser =
    currentUserQuery.data?.status === 200 ? currentUserQuery.data.data.data : undefined;
  const isUnauthenticated =
    currentUserQuery.error?.status === 401 ||
    (currentUserQuery.data !== undefined && currentUserQuery.data.status !== 200);

  if (isLoginPage) return <Outlet />;
  if (isUnauthenticated) return <Navigate to="/login" replace />;
  if (currentUserQuery.isLoading) {
    return (
      <main className="flex min-h-svh items-center justify-center gap-2 bg-muted text-sm text-muted-foreground">
        <Spinner />
        Cargando sesión…
      </main>
    );
  }
  if (!currentUser) {
    return (
      <main className="flex min-h-svh flex-col items-center justify-center gap-4 bg-muted px-4 text-center">
        <p className="font-medium">No pudimos validar la sesión.</p>
        <Button variant="outline" onClick={() => void currentUserQuery.mutate()}>
          Intentar de nuevo
        </Button>
      </main>
    );
  }

  // Quien abre una sección que su rol no permite regresa a la suya.
  if (!canAccessPath(currentUser.role, pathname)) {
    return <Navigate to={homePath(currentUser.role)} replace />;
  }

  async function handleLogout() {
    try {
      await logout.trigger();
    } finally {
      await currentUserQuery.mutate(undefined, { revalidate: false });
      void navigate({ to: "/login", replace: true });
    }
  }

  return (
    <SidebarProvider>
      <AppSidebar
        pathname={pathname}
        user={currentUser}
        isLoggingOut={logout.isMutating}
        onLogout={() => void handleLogout()}
      />
      <SidebarInset className="min-w-0 bg-muted">
        <header className="sticky top-0 z-10 flex h-14 items-center gap-2 border-b bg-background px-4 md:hidden">
          <SidebarTrigger aria-label="Abrir navegación" />
          <AppLogo className="size-7" />
          <span className="font-semibold">NorthPost</span>
        </header>
        <Outlet />
      </SidebarInset>
    </SidebarProvider>
  );
}

function AppSidebar({
  pathname,
  user,
  isLoggingOut,
  onLogout,
}: {
  pathname: string;
  user: User;
  isLoggingOut: boolean;
  onLogout: () => void;
}) {
  const { isMobile, setOpenMobile } = useSidebar();
  const closeOnMobile = () => {
    if (isMobile) setOpenMobile(false);
  };

  return (
    <Sidebar collapsible="icon">
      <SidebarHeader className="px-3 pt-4 pb-0 group-data-[collapsible=icon]:px-2">
        <Link
          to={homePath(user.role)}
          onClick={closeOnMobile}
          className="flex items-center gap-2 rounded-md p-2 outline-hidden focus-visible:ring-2 focus-visible:ring-sidebar-ring group-data-[collapsible=icon]:p-0"
        >
          <AppLogo className="shrink-0" />
          <span className="flex min-w-0 flex-col group-data-[collapsible=icon]:hidden">
            <span className="text-base leading-6 font-semibold text-foreground">NorthPost</span>
            <span className="text-xs text-muted-foreground">Cenas navideñas</span>
          </span>
        </Link>
      </SidebarHeader>

      <SidebarContent className="px-3 group-data-[collapsible=icon]:px-2">
        <SidebarGroup className="p-0">
          <SidebarGroupLabel className="h-auto px-3 pt-4 pb-2 text-xs font-medium text-muted-foreground uppercase">
            Gestión
          </SidebarGroupLabel>
          <SidebarGroupContent>
            <SidebarMenu className="gap-1">
              {navigationFor(user.role).map((item) => (
                <SidebarMenuItem key={item.label}>
                  <NavigationButton item={item} pathname={pathname} onNavigate={closeOnMobile} />
                </SidebarMenuItem>
              ))}
            </SidebarMenu>
          </SidebarGroupContent>
        </SidebarGroup>
      </SidebarContent>

      <SidebarFooter className="px-3 pb-4 group-data-[collapsible=icon]:px-2">
        <div className="flex items-center gap-2 overflow-hidden rounded-lg border bg-background p-2 group-data-[collapsible=icon]:flex-col group-data-[collapsible=icon]:border-0 group-data-[collapsible=icon]:bg-transparent group-data-[collapsible=icon]:p-0">
          <Avatar className="size-8 shrink-0">
            <AvatarFallback className="text-xs font-medium">{initials(user)}</AvatarFallback>
          </Avatar>
          <div className="flex min-w-0 flex-1 flex-col group-data-[collapsible=icon]:hidden">
            <span className="truncate text-sm font-medium text-foreground">
              {user.firstName} {user.lastName}
            </span>
            <span className="truncate text-xs text-muted-foreground">{ROLE_LABELS[user.role]}</span>
          </div>
          <Tooltip>
            <TooltipTrigger
              render={
                <Button
                  variant="ghost"
                  size="icon"
                  aria-label="Cerrar sesión"
                  disabled={isLoggingOut}
                  onClick={onLogout}
                />
              }
            >
              {isLoggingOut ? <Spinner /> : <LogOut />}
            </TooltipTrigger>
            <TooltipContent side={isMobile ? "top" : "right"}>Cerrar sesión</TooltipContent>
          </Tooltip>
        </div>
      </SidebarFooter>

      <SidebarRail aria-label="Contraer o expandir navegación" title="Contraer o expandir" />
    </Sidebar>
  );
}

const navigationButtonClassName =
  "h-9 px-3 text-sidebar-foreground hover:bg-sidebar-foreground/5 hover:text-foreground data-active:hover:bg-sidebar-accent data-active:hover:text-sidebar-accent-foreground";

function NavigationButton({
  item,
  pathname,
  onNavigate,
}: {
  item: NavigationItem;
  pathname: string;
  onNavigate: () => void;
}) {
  const Icon = item.icon;

  return (
    <SidebarMenuButton
      isActive={isActivePath(pathname, item.path)}
      tooltip={item.label}
      className={navigationButtonClassName}
      render={<Link to={item.path} onClick={onNavigate} />}
    >
      <Icon />
      <span>{item.label}</span>
    </SidebarMenuButton>
  );
}

function isActivePath(pathname: string, path: NavigationItem["path"]) {
  return path === "/" ? pathname === "/" : pathname === path || pathname.startsWith(`${path}/`);
}

function initials(user: User) {
  return `${user.firstName.charAt(0)}${user.lastName.charAt(0)}`.toUpperCase();
}
