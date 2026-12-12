import { useState, type FormEvent } from "react";
import { Trash2 } from "lucide-react";

import { usePatchUsersUserId, usePostUsers } from "@/api/generated/users/users";
import type { CreateUserRole, UpdateUser, User } from "@/api/generated/models";
import { ApiError } from "@/api/http-client";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogClose,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Field, FieldDescription, FieldGroup, FieldLabel } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Spinner } from "@/components/ui/spinner";
import { ASSIGNABLE_ROLES, ROLE_DESCRIPTIONS, ROLE_LABELS } from "@/features/auth/roles";
import { getApiErrorCode, getApiErrorMessage } from "@/lib/api-error";

const MIN_PASSWORD = 12;

const errorMessages: Record<string, string> = {
  VALIDATION_ERROR: "Revisa los datos del usuario.",
  USER_NAME_CONFLICT: "Ya existe un usuario con ese nombre de usuario.",
  USER_NOT_FOUND: "Este usuario ya no existe. Recarga la página.",
  SUPER_ADMIN_LOCKED: "El super admin no se puede editar.",
  CANNOT_CHANGE_OWN_ROLE: "No puedes cambiar tu propio rol.",
};

type FieldName = "firstName" | "lastName" | "userName" | "password";
type FormError = { field?: FieldName; message: string };

type UserFormDialogProps = {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  /** Con usuario = editar; sin usuario = crear. */
  user?: User;
  currentUserId: string;
  onSaved: () => Promise<unknown>;
  onDelete: (user: User) => void;
};

export function UserFormDialog({
  open,
  onOpenChange,
  user,
  currentUserId,
  onSaved,
  onDelete,
}: UserFormDialogProps) {
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-lg">
        {open && (
          <UserForm
            key={user?.id ?? "new"}
            user={user}
            isSelf={user?.id === currentUserId}
            onSaved={async () => {
              await onSaved();
              onOpenChange(false);
            }}
            onDelete={onDelete}
          />
        )}
      </DialogContent>
    </Dialog>
  );
}

function UserForm({
  user,
  isSelf,
  onSaved,
  onDelete,
}: {
  user?: User;
  isSelf: boolean;
  onSaved: () => Promise<void>;
  onDelete: (user: User) => void;
}) {
  const isEditing = user !== undefined;
  const initialRole: CreateUserRole = user?.role === "admin" ? "admin" : "seller";
  const [firstName, setFirstName] = useState(user?.firstName ?? "");
  const [lastName, setLastName] = useState(user?.lastName ?? "");
  const [userName, setUserName] = useState(user?.userName ?? "");
  const [role, setRole] = useState<CreateUserRole>(initialRole);
  const [password, setPassword] = useState("");
  const [error, setError] = useState<FormError>();
  const create = usePostUsers<ApiError>();
  const update = usePatchUsersUserId<ApiError>(user?.id ?? "");
  const isSaving = create.isMutating || update.isMutating;

  const values = {
    firstName: firstName.trim(),
    lastName: lastName.trim(),
    userName: userName.trim().toLowerCase(),
  };
  const changes: UpdateUser = {};
  if (values.firstName !== (user?.firstName ?? "")) changes.firstName = values.firstName;
  if (values.lastName !== (user?.lastName ?? "")) changes.lastName = values.lastName;
  if (values.userName !== (user?.userName ?? "")) changes.userName = values.userName;
  if (isEditing && role !== initialRole) changes.role = role;
  if (password) changes.password = password;
  const hasChanges = Object.keys(changes).length > 0;

  function validate(): FormError | undefined {
    if (!values.firstName) return { field: "firstName", message: "Escribe el nombre." };
    if (!values.lastName) return { field: "lastName", message: "Escribe el apellido." };
    if (values.userName.length < 3) {
      return { field: "userName", message: "El usuario debe tener al menos 3 caracteres." };
    }
    if ((!isEditing || password) && password.length < MIN_PASSWORD) {
      return {
        field: "password",
        message: `La contraseña debe tener al menos ${MIN_PASSWORD} caracteres.`,
      };
    }
    return undefined;
  }

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const invalid = validate();
    if (invalid) {
      setError(invalid);
      return;
    }
    setError(undefined);
    try {
      if (isEditing) await update.trigger(changes);
      else await create.trigger({ ...values, password, role });
      await onSaved();
    } catch (cause) {
      setError({
        field: getApiErrorCode(cause) === "USER_NAME_CONFLICT" ? "userName" : undefined,
        message: getApiErrorMessage(
          cause,
          errorMessages,
          "No pudimos guardar el usuario. Inténtalo de nuevo.",
        ),
      });
    }
  }

  const invalid = (field: FieldName) => (error?.field === field ? true : undefined);

  return (
    <form noValidate onSubmit={handleSubmit} className="grid gap-4">
      <DialogHeader>
        <DialogTitle>{isEditing ? "Editar usuario" : "Nuevo usuario"}</DialogTitle>
        <DialogDescription>
          {isEditing
            ? `${user.firstName} ${user.lastName}`
            : "Dale acceso al sistema a alguien del equipo."}
        </DialogDescription>
      </DialogHeader>

      <FieldGroup className="gap-4">
        <div className="grid gap-4 sm:grid-cols-2">
          <Field data-invalid={invalid("firstName")}>
            <FieldLabel htmlFor="user-first-name">Nombre</FieldLabel>
            <Input
              id="user-first-name"
              value={firstName}
              onChange={(event) => setFirstName(event.target.value)}
              autoFocus
              autoComplete="off"
              maxLength={100}
              placeholder="Ana"
              aria-invalid={invalid("firstName")}
            />
          </Field>
          <Field data-invalid={invalid("lastName")}>
            <FieldLabel htmlFor="user-last-name">Apellido</FieldLabel>
            <Input
              id="user-last-name"
              value={lastName}
              onChange={(event) => setLastName(event.target.value)}
              autoComplete="off"
              maxLength={150}
              placeholder="Ruiz"
              aria-invalid={invalid("lastName")}
            />
          </Field>
        </div>

        <Field data-invalid={invalid("userName")}>
          <FieldLabel htmlFor="user-user-name">Usuario</FieldLabel>
          <Input
            id="user-user-name"
            value={userName}
            onChange={(event) => setUserName(event.target.value)}
            autoComplete="off"
            autoCapitalize="none"
            spellCheck={false}
            maxLength={100}
            placeholder="ana.ruiz"
            aria-invalid={invalid("userName")}
            aria-describedby="user-user-name-help"
          />
          <FieldDescription id="user-user-name-help">
            Con este nombre inicia sesión.
          </FieldDescription>
        </Field>

        <Field>
          <FieldLabel htmlFor="user-role">Rol</FieldLabel>
          <Select
            value={role}
            onValueChange={(value) => {
              if (value) setRole(value as CreateUserRole);
            }}
            disabled={isSelf}
          >
            <SelectTrigger id="user-role" className="w-full" aria-describedby="user-role-help">
              <SelectValue>{ROLE_LABELS[role]}</SelectValue>
            </SelectTrigger>
            <SelectContent>
              {ASSIGNABLE_ROLES.map((option) => (
                <SelectItem key={option} value={option}>
                  {ROLE_LABELS[option]}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
          <FieldDescription id="user-role-help">
            {isSelf ? "No puedes cambiar tu propio rol." : ROLE_DESCRIPTIONS[role]}
          </FieldDescription>
        </Field>

        <Field data-invalid={invalid("password")}>
          <FieldLabel htmlFor="user-password">
            {isEditing ? "Nueva contraseña" : "Contraseña"}
          </FieldLabel>
          <Input
            id="user-password"
            type="password"
            value={password}
            onChange={(event) => setPassword(event.target.value)}
            autoComplete="new-password"
            maxLength={200}
            placeholder={isEditing ? "Déjala vacía para no cambiarla" : "••••••••••••"}
            aria-invalid={invalid("password")}
            aria-describedby="user-password-help"
          />
          <FieldDescription id="user-password-help">
            {isEditing
              ? `Mínimo ${MIN_PASSWORD} caracteres. Al cambiarla se cierran sus sesiones abiertas.`
              : `Mínimo ${MIN_PASSWORD} caracteres.`}
          </FieldDescription>
        </Field>

        {error && (
          <Alert variant="destructive">
            <AlertDescription>{error.message}</AlertDescription>
          </Alert>
        )}
      </FieldGroup>

      <DialogFooter>
        {isEditing && !isSelf && (
          <Button
            type="button"
            variant="ghost"
            className="text-destructive hover:bg-destructive/10 hover:text-destructive sm:mr-auto"
            onClick={() => onDelete(user)}
          >
            <Trash2 data-icon="inline-start" />
            Eliminar
          </Button>
        )}
        <DialogClose render={<Button type="button" variant="outline" />}>Cancelar</DialogClose>
        <Button type="submit" disabled={isSaving || !hasChanges}>
          {isSaving && <Spinner data-icon="inline-start" />}
          {isEditing ? "Guardar" : "Crear usuario"}
        </Button>
      </DialogFooter>
    </form>
  );
}
