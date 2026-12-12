import { useEffect, useState, type ComponentType } from "react";
import { Link, Navigate, Outlet, useLocation, useNavigate } from "@tanstack/react-router";
import { House, LogOut, Menu, Store, X } from "lucide-react";

import { useGetAuthMe, usePostAuthLogout } from "@/api/generated/authentication/authentication";
import { ApiError } from "@/api/http-client";
import { AppLogo } from "@/components/app-logo";
import { Button } from "@/components/ui/button";
import { Spinner } from "@/components/ui/spinner";

type NavigationItem = {
  label: string;
  path: "/" | "/branches";
  icon: ComponentType<{ className?: string }>;
};

const navigationGroups: Array<{ label: string; items: NavigationItem[] }> = [
  {
    label: "General",
    items: [{ label: "Inicio", path: "/", icon: House }],
  },
  {
    label: "Gestión",
    items: [{ label: "Sucursales", path: "/branches", icon: Store }],
  },
];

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
  const [isNavigationOpen, setIsNavigationOpen] = useState(false);
  const [isSidebarVisible, setIsSidebarVisible] = useState(true);

  useEffect(() => {
    if (!isNavigationOpen) return;

    function closeOnEscape(event: KeyboardEvent) {
      if (event.key === "Escape") setIsNavigationOpen(false);
    }

    document.addEventListener("keydown", closeOnEscape);
    return () => document.removeEventListener("keydown", closeOnEscape);
  }, [isNavigationOpen]);

  if (isLoginPage) return <Outlet />;
  if (isUnauthenticated) return <Navigate to="/login" replace />;
  if (currentUserQuery.isLoading) {
    return (
      <main className="flex min-h-svh items-center justify-center gap-2 text-sm text-muted-foreground">
        <Spinner />
        Cargando sesión…
      </main>
    );
  }
  if (!currentUser) {
    return (
      <main className="flex min-h-svh flex-col items-center justify-center gap-4 px-4 text-center">
        <p className="font-medium">No pudimos validar la sesión.</p>
        <Button variant="outline" onClick={() => void currentUserQuery.mutate()}>
          Intentar de nuevo
        </Button>
      </main>
    );
  }

  async function handleLogout() {
    try {
      await logout.trigger();
    } finally {
      await currentUserQuery.mutate(undefined, { revalidate: false });
      void navigate({ to: "/login", replace: true });
    }
  }

  const visibleItems = navigationGroups.flatMap((group) => group.items);

  return (
    <div
      className={`min-h-screen bg-[#fbfbfc] transition-[padding] duration-200 ${
        isSidebarVisible ? "lg:pl-[232px]" : "lg:pl-16"
      }`}
    >
      {isSidebarVisible ? (
        <aside className="fixed inset-y-0 left-0 z-50 hidden w-[232px] lg:flex">
          <SidebarContent pathname={pathname} groups={navigationGroups} />
        </aside>
      ) : (
        <aside className="fixed inset-y-0 left-0 z-50 hidden w-16 flex-col items-center gap-2 border-r border-neutral-200 bg-white py-4 lg:flex">
          <AppLogo className="mb-2 size-9" />
          <nav aria-label="Navegación principal" className="flex flex-col items-center gap-1">
            {visibleItems.map((item) => {
              const Icon = item.icon;
              const active = isActivePath(pathname, item.path);
              return (
                <Link
                  key={item.path}
                  to={item.path}
                  title={item.label}
                  aria-label={item.label}
                  aria-current={active ? "page" : undefined}
                  className={`flex size-10 items-center justify-center rounded-xl transition-colors ${
                    active
                      ? "bg-neutral-100 text-neutral-950"
                      : "text-neutral-500 hover:bg-neutral-100 hover:text-neutral-950"
                  }`}
                >
                  <Icon className="size-5" />
                </Link>
              );
            })}
          </nav>
        </aside>
      )}

      {isNavigationOpen && (
        <div className="fixed inset-0 z-[60] lg:hidden">
          <button
            type="button"
            aria-label="Cerrar navegación"
            className="absolute inset-0 bg-foreground/45 backdrop-blur-[1px]"
            onClick={() => setIsNavigationOpen(false)}
          />
          <aside
            role="dialog"
            aria-modal="true"
            aria-label="Navegación principal"
            className="relative h-full w-[min(232px,calc(100vw-48px))] shadow-2xl"
          >
            <Button
              variant="ghost"
              size="icon"
              aria-label="Cerrar navegación"
              className="absolute top-5 right-4 z-10 text-neutral-500 hover:bg-neutral-100 hover:text-neutral-950"
              onClick={() => setIsNavigationOpen(false)}
            >
              <X className="size-5" />
            </Button>
            <SidebarContent
              pathname={pathname}
              groups={navigationGroups}
              onNavigate={() => setIsNavigationOpen(false)}
            />
          </aside>
        </div>
      )}

      <div className="min-h-screen">
        <header className="sticky top-0 z-40 flex h-[64px] items-center justify-between gap-3 border-b bg-background/95 px-3 backdrop-blur sm:px-6">
          <div className="flex min-w-0 items-center gap-2 sm:gap-3">
            <Button
              variant="ghost"
              size="icon-lg"
              aria-label="Abrir navegación"
              className="lg:hidden"
              onClick={() => setIsNavigationOpen(true)}
            >
              <Menu className="size-5" />
            </Button>
            <Button
              variant="ghost"
              size="icon-lg"
              aria-label={isSidebarVisible ? "Ocultar navegación" : "Mostrar navegación"}
              aria-expanded={isSidebarVisible}
              className="hidden lg:inline-flex"
              onClick={() => setIsSidebarVisible((visible) => !visible)}
            >
              <Menu className="size-5" />
            </Button>
            <p className="text-sm text-muted-foreground sm:text-base">NorthPost</p>
          </div>

          <div className="flex shrink-0 items-center gap-2">
            <span className="hidden text-sm font-medium sm:inline">
              {currentUser.firstName} {currentUser.lastName}
            </span>
            <Button
              variant="ghost"
              size="lg"
              disabled={logout.isMutating}
              onClick={() => void handleLogout()}
            >
              <LogOut data-icon="inline-start" />
              Cerrar sesión
            </Button>
          </div>
        </header>

        <Outlet />
      </div>
    </div>
  );
}

function isActivePath(pathname: string, path: NavigationItem["path"]) {
  return pathname === path || (path !== "/" && pathname.startsWith(`${path}/`));
}

function SidebarContent({
  pathname,
  groups,
  onNavigate,
}: {
  pathname: string;
  groups: Array<{ label: string; items: NavigationItem[] }>;
  onNavigate?: () => void;
}) {
  return (
    <div className="flex h-full w-full flex-col border-r border-neutral-200 bg-white text-neutral-600">
      <div className="flex h-[76px] items-center gap-3 px-5">
        <AppLogo className="size-9 shrink-0" />
        <p className="text-lg leading-6 font-semibold tracking-tight text-neutral-950">NorthPost</p>
      </div>

      <nav aria-label="Navegación principal" className="flex-1 overflow-y-auto px-3 py-2">
        {groups.map((group) => (
          <div key={group.label} className="mb-6">
            <p className="mb-2 px-3 text-[10px] font-semibold tracking-[0.2em] text-neutral-400 uppercase">
              {group.label}
            </p>
            <div className="space-y-1">
              {group.items.map((item) => {
                const Icon = item.icon;
                const isActive = isActivePath(pathname, item.path);
                return (
                  <Link
                    key={item.path}
                    to={item.path}
                    aria-current={isActive ? "page" : undefined}
                    onClick={onNavigate}
                    className={`flex h-10 items-center gap-3 rounded-xl px-3 text-sm transition-colors ${
                      isActive
                        ? "bg-neutral-100 font-medium text-neutral-950"
                        : "hover:bg-neutral-50 hover:text-neutral-950"
                    }`}
                  >
                    <Icon className="size-4 shrink-0" />
                    <span>{item.label}</span>
                  </Link>
                );
              })}
            </div>
          </div>
        ))}
      </nav>
    </div>
  );
}
