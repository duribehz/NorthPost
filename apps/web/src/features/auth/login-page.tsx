import { useEffect, useState, type FormEvent } from "react";
import { useNavigate } from "@tanstack/react-router";
import { CircleAlert } from "lucide-react";

import { useGetAuthMe, usePostAuthLogin } from "@/api/generated/authentication/authentication";
import { ApiError } from "@/api/http-client";
import { AppLogo } from "@/components/app-logo";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Checkbox } from "@/components/ui/checkbox";
import { Field, FieldDescription, FieldGroup, FieldLabel } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { Spinner } from "@/components/ui/spinner";

export function LoginPage() {
  const navigate = useNavigate();
  const login = usePostAuthLogin<ApiError>();
  const currentUserQuery = useGetAuthMe<ApiError>({
    swr: { revalidateOnFocus: false, shouldRetryOnError: false },
  });
  const [userName, setUserName] = useState("");
  const [password, setPassword] = useState("");
  const [remember, setRemember] = useState(false);
  const [error, setError] = useState("");
  const [showPasswordHelp, setShowPasswordHelp] = useState(false);
  const invalidCredentials = error !== "" && error === INVALID_CREDENTIALS_MESSAGE;

  // Someone already signed in goes straight into the app.
  useEffect(() => {
    if (!currentUserQuery.isValidating && currentUserQuery.data?.status === 200) {
      void navigate({ to: "/", replace: true });
    }
  }, [currentUserQuery.data, currentUserQuery.isValidating, navigate]);

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!userName.trim() || !password) {
      setError("Escribe tu usuario y tu contraseña.");
      return;
    }
    setError("");
    try {
      await login.trigger({ userName: userName.trim(), password, remember });
      await currentUserQuery.mutate();
      void navigate({ to: "/", replace: true });
    } catch (cause) {
      setError(
        cause instanceof ApiError && (cause.status === 401 || cause.status === 400)
          ? INVALID_CREDENTIALS_MESSAGE
          : "No pudimos iniciar sesión. Inténtalo de nuevo.",
      );
    }
  }

  return (
    <main className="flex min-h-svh flex-col items-center justify-center gap-6 bg-muted px-4 py-10">
      <Card className="w-full max-w-[400px] gap-4 rounded-lg shadow-md [--card-spacing:--spacing(8)]">
        <CardHeader className="justify-items-center gap-2 text-center">
          <AppLogo />
          <CardTitle className="text-xl leading-7 font-semibold tracking-tight">
            Inicia sesión
          </CardTitle>
          <CardDescription className="text-sm">
            Ingresa con tu usuario para capturar y administrar pedidos.
          </CardDescription>
        </CardHeader>

        <CardContent>
          <form onSubmit={handleSubmit} noValidate>
            <FieldGroup className="gap-4">
              <Field data-invalid={invalidCredentials || undefined}>
                <FieldLabel htmlFor="login-user-name">Usuario</FieldLabel>
                <Input
                  id="login-user-name"
                  name="username"
                  autoComplete="username"
                  autoCapitalize="none"
                  spellCheck={false}
                  autoFocus
                  required
                  placeholder="tu.usuario"
                  aria-invalid={invalidCredentials || undefined}
                  value={userName}
                  onChange={(event) => setUserName(event.currentTarget.value)}
                  className="h-9"
                />
              </Field>

              <Field data-invalid={invalidCredentials || undefined}>
                <FieldLabel htmlFor="login-password">Contraseña</FieldLabel>
                <Input
                  id="login-password"
                  name="password"
                  type="password"
                  autoComplete="current-password"
                  required
                  placeholder="••••••••"
                  aria-invalid={invalidCredentials || undefined}
                  value={password}
                  onChange={(event) => setPassword(event.currentTarget.value)}
                  className="h-9"
                />
              </Field>

              <Field orientation="horizontal">
                <Checkbox
                  id="login-remember"
                  checked={remember}
                  onCheckedChange={(checked) => setRemember(checked === true)}
                />
                <FieldLabel htmlFor="login-remember">Mantener sesión iniciada</FieldLabel>
              </Field>

              {error && (
                <Alert variant="destructive" role="alert">
                  <CircleAlert />
                  <AlertDescription>{error}</AlertDescription>
                </Alert>
              )}

              <Button
                type="submit"
                size="lg"
                className="h-10 w-full px-6"
                disabled={login.isMutating}
              >
                {login.isMutating && <Spinner data-icon="inline-start" />}
                {login.isMutating ? "Iniciando sesión…" : "Iniciar sesión"}
              </Button>

              <Field className="gap-1">
                <Button
                  type="button"
                  variant="link"
                  size="sm"
                  className="h-8 w-fit! self-start px-3 text-sm font-medium"
                  aria-expanded={showPasswordHelp}
                  aria-controls="login-password-help"
                  onClick={() => setShowPasswordHelp((shown) => !shown)}
                >
                  ¿Olvidaste tu contraseña?
                </Button>
                {showPasswordHelp && (
                  <FieldDescription id="login-password-help" className="px-3">
                    Pide a un compañero con acceso que te asigne una nueva desde Usuarios.
                  </FieldDescription>
                )}
              </Field>
            </FieldGroup>
          </form>
        </CardContent>
      </Card>

      <p className="text-xs text-muted-foreground">© 2026 NorthPost · Cenas navideñas</p>
    </main>
  );
}

const INVALID_CREDENTIALS_MESSAGE = "El usuario o la contraseña no son correctos.";
