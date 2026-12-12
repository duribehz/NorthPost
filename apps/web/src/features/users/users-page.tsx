import { useState } from "react";
import { useSWRConfig } from "swr";
import { Ellipsis, Lock, Pencil, RefreshCw, Trash2, UserPlus, Users } from "lucide-react";

import { getGetAuthMeKey, useGetAuthMe } from "@/api/generated/authentication/authentication";
import type { User, UserRole } from "@/api/generated/models";
import { useGetUsers } from "@/api/generated/users/users";
import { ApiError } from "@/api/http-client";
import { Avatar, AvatarFallback } from "@/components/ui/avatar";
import { Badge } from "@/components/ui/badge";
import {
  Breadcrumb,
  BreadcrumbItem,
  BreadcrumbList,
  BreadcrumbPage,
  BreadcrumbSeparator,
} from "@/components/ui/breadcrumb";
import { Button } from "@/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import {
  Empty,
  EmptyContent,
  EmptyDescription,
  EmptyHeader,
  EmptyMedia,
  EmptyTitle,
} from "@/components/ui/empty";
import { Skeleton } from "@/components/ui/skeleton";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip";
import { ROLE_LABELS } from "@/features/auth/roles";
import { DeleteUserDialog } from "./delete-user-dialog";
import { UserFormDialog } from "./user-form-dialog";

type FormState = { open: false } | { open: true; user?: User };

const ROLE_ORDER: Record<UserRole, number> = { super_admin: 0, admin: 1, seller: 2 };
const ROLE_BADGE: Record<UserRole, "default" | "secondary" | "outline"> = {
  super_admin: "default",
  admin: "secondary",
  seller: "outline",
};

export function UsersPage() {
  const { mutate } = useSWRConfig();
  const usersQuery = useGetUsers<ApiError>();
  const meQuery = useGetAuthMe<ApiError>();
  const currentUserId = meQuery.data?.status === 200 ? meQuery.data.data.data.id : "";
  const users = (usersQuery.data?.status === 200 ? usersQuery.data.data.data : []).toSorted(
    (a, b) => ROLE_ORDER[a.role] - ROLE_ORDER[b.role],
  );
  const [form, setForm] = useState<FormState>({ open: false });
  const [userToDelete, setUserToDelete] = useState<User>();

  // Si alguien se edita a sí mismo, la barra lateral también debe mostrar el cambio.
  const refresh = () => Promise.all([usersQuery.mutate(), mutate(getGetAuthMeKey())]);

  return (
    <div className="flex w-full flex-col gap-6 p-4 sm:p-8">
      <header className="flex flex-col gap-4 sm:flex-row sm:items-end">
        <div className="flex flex-1 flex-col gap-1">
          <Breadcrumb>
            <BreadcrumbList className="text-xs">
              <BreadcrumbItem>NorthPost</BreadcrumbItem>
              <BreadcrumbSeparator />
              <BreadcrumbItem>
                <BreadcrumbPage className="text-muted-foreground">Usuarios</BreadcrumbPage>
              </BreadcrumbItem>
            </BreadcrumbList>
          </Breadcrumb>
          <h1 className="text-2xl font-semibold tracking-[-0.5px]">Usuarios</h1>
          <p className="text-sm text-muted-foreground">
            Personas con acceso al sistema y lo que cada una puede hacer.
          </p>
        </div>
        <Button size="lg" className="h-9 px-4" onClick={() => setForm({ open: true })}>
          <UserPlus data-icon="inline-start" />
          Nuevo usuario
        </Button>
      </header>

      {usersQuery.error ? (
        <Empty className="border bg-card">
          <EmptyHeader>
            <EmptyMedia variant="icon">
              <RefreshCw />
            </EmptyMedia>
            <EmptyTitle>No pudimos cargar los usuarios</EmptyTitle>
            <EmptyDescription>Revisa tu conexión e inténtalo de nuevo.</EmptyDescription>
          </EmptyHeader>
          <EmptyContent>
            <Button variant="outline" onClick={() => void usersQuery.mutate()}>
              Intentar de nuevo
            </Button>
          </EmptyContent>
        </Empty>
      ) : !usersQuery.isLoading && users.length === 0 ? (
        <Empty className="border bg-card">
          <EmptyHeader>
            <EmptyMedia variant="icon">
              <Users />
            </EmptyMedia>
            <EmptyTitle>Aún no hay usuarios</EmptyTitle>
          </EmptyHeader>
        </Empty>
      ) : (
        <div className="overflow-hidden rounded-lg border bg-card">
          <Table>
            <TableHeader className="bg-muted">
              <TableRow className="hover:bg-transparent">
                <TableHead className="h-10 px-3 font-medium text-muted-foreground">
                  Nombre
                </TableHead>
                <TableHead className="hidden h-10 px-3 font-medium text-muted-foreground sm:table-cell">
                  Usuario
                </TableHead>
                <TableHead className="h-10 w-36 px-3 font-medium text-muted-foreground">
                  Rol
                </TableHead>
                <TableHead className="h-10 w-14 px-3">
                  <span className="sr-only">Acciones</span>
                </TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {usersQuery.isLoading
                ? Array.from({ length: 3 }, (_, index) => (
                    <TableRow key={index} className="hover:bg-transparent">
                      <TableCell className="h-[52px] px-3">
                        <Skeleton className="h-4 w-40" />
                      </TableCell>
                      <TableCell className="hidden px-3 sm:table-cell">
                        <Skeleton className="h-4 w-24" />
                      </TableCell>
                      <TableCell className="px-3">
                        <Skeleton className="h-5 w-20" />
                      </TableCell>
                      <TableCell className="px-3" />
                    </TableRow>
                  ))
                : users.map((user) => {
                    const isSelf = user.id === currentUserId;
                    return (
                      <TableRow key={user.id}>
                        <TableCell className="h-[52px] max-w-0 px-3">
                          <div className="flex items-center gap-2">
                            <Avatar className="size-6 shrink-0">
                              <AvatarFallback className="text-[10px] font-medium">
                                {`${user.firstName.charAt(0)}${user.lastName.charAt(0)}`.toUpperCase()}
                              </AvatarFallback>
                            </Avatar>
                            <span className="truncate font-medium">
                              {user.firstName} {user.lastName}
                            </span>
                            {isSelf && <span className="shrink-0 text-muted-foreground">(tú)</span>}
                          </div>
                        </TableCell>
                        <TableCell className="hidden px-3 text-muted-foreground sm:table-cell">
                          @{user.userName}
                        </TableCell>
                        <TableCell className="px-3">
                          <Badge variant={ROLE_BADGE[user.role]}>{ROLE_LABELS[user.role]}</Badge>
                        </TableCell>
                        <TableCell className="px-3 text-right">
                          {user.role === "super_admin" ? (
                            <Tooltip>
                              <TooltipTrigger
                                render={
                                  <span
                                    tabIndex={0}
                                    aria-label="El super admin no se puede editar"
                                    className="inline-flex size-7 items-center justify-center rounded-md text-muted-foreground outline-hidden focus-visible:ring-2 focus-visible:ring-ring"
                                  />
                                }
                              >
                                <Lock className="size-4" />
                              </TooltipTrigger>
                              <TooltipContent side="left">
                                El super admin no se puede editar ni eliminar.
                              </TooltipContent>
                            </Tooltip>
                          ) : (
                            <DropdownMenu>
                              <DropdownMenuTrigger
                                render={
                                  <Button
                                    variant="ghost"
                                    size="icon-sm"
                                    aria-label={`Acciones de ${user.firstName} ${user.lastName}`}
                                  />
                                }
                              >
                                <Ellipsis />
                              </DropdownMenuTrigger>
                              <DropdownMenuContent align="end" className="w-44">
                                <DropdownMenuItem onClick={() => setForm({ open: true, user })}>
                                  <Pencil />
                                  Editar
                                </DropdownMenuItem>
                                <DropdownMenuItem
                                  variant="destructive"
                                  disabled={isSelf}
                                  onClick={() => setUserToDelete(user)}
                                >
                                  <Trash2 />
                                  Eliminar
                                </DropdownMenuItem>
                              </DropdownMenuContent>
                            </DropdownMenu>
                          )}
                        </TableCell>
                      </TableRow>
                    );
                  })}
            </TableBody>
          </Table>
        </div>
      )}

      <UserFormDialog
        open={form.open}
        user={form.open ? form.user : undefined}
        currentUserId={currentUserId}
        onOpenChange={(open) => {
          if (!open) setForm({ open: false });
        }}
        onSaved={refresh}
        onDelete={(user) => {
          setForm({ open: false });
          setUserToDelete(user);
        }}
      />
      <DeleteUserDialog
        user={userToDelete}
        onOpenChange={(open) => {
          if (!open) setUserToDelete(undefined);
        }}
        onDeleted={() => usersQuery.mutate()}
      />
    </div>
  );
}
