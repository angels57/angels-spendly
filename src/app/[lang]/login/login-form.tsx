"use client";

import { useActionState, useEffect, useRef, useState } from "react";
import { Eye, EyeOff, Loader2, MailCheck } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { useT } from "@/i18n/provider";
import {
  requestPasswordReset,
  sendMagicLink,
  signInWithPassword,
  signUp,
  type LoginState,
} from "./actions";

type Mode = "password" | "signup" | "reset" | "link";

const MODES: Record<
  Mode,
  {
    action: (prev: LoginState, formData: FormData) => Promise<LoginState>;
    password?: "current-password" | "new-password";
  }
> = {
  password: { action: signInWithPassword, password: "current-password" },
  signup: { action: signUp, password: "new-password" },
  reset: { action: requestPasswordReset },
  link: { action: sendMagicLink },
};

export function LoginForm({ linkError }: { linkError: boolean }) {
  const [mode, setMode] = useState<Mode>("password");
  const [focusId, setFocusId] = useState<string>();
  useEffect(() => {
    if (focusId) document.getElementById(focusId)?.focus();
  }, [focusId]);

  // El correo se conserva al cambiar de modo.
  const [email, setEmail] = useState("");

  return (
    <AuthForm
      // key: cada modo empieza con su propio estado limpio.
      key={mode}
      switched={Boolean(focusId)}
      mode={mode}
      onModeChange={(next) => {
        setFocusId(next === "password" ? `open-${mode}` : "auth-title");
        setMode(next);
      }}
      email={email}
      onEmailChange={setEmail}
      linkError={linkError}
    />
  );
}

function AuthForm({
  switched,
  mode,
  onModeChange,
  email,
  onEmailChange,
  linkError,
}: {
  mode: Mode;
  onModeChange: (mode: Mode) => void;
  switched: boolean;
  email: string;
  onEmailChange: (email: string) => void;
  linkError: boolean;
}) {
  const t = useT();
  const emailInput = useRef<HTMLInputElement>(null);
  // El navegador puede rellenar el correo antes de que React conecte los eventos.
  useEffect(() => {
    if (emailInput.current?.value) onEmailChange(emailInput.current.value);
  }, [onEmailChange]);
  const [visible, setVisible] = useState(false);
  const title = {
    password: t.auth.passwordTitle,
    signup: t.auth.signupTitle,
    reset: t.auth.forgot,
    link: t.auth.magicLink,
  }[mode];
  const { action: modeAction, password } = MODES[mode];
  const [state, action, pending] = useActionState<LoginState, FormData>(
    modeAction,
    { status: "idle" },
  );

  if (state.status === "sent") {
    return (
      <div className="flex flex-col items-center gap-3 text-center [overflow-wrap:anywhere]">
        <MailCheck className="size-10 text-primary" />
        <h2
          tabIndex={-1}
          ref={(node) => {
            node?.focus();
          }}
          className="font-semibold"
        >
          {t.auth.sent.title}
        </h2>
        <p className="text-sm text-muted-foreground">
          {t.auth.sent.intro} <strong>{state.email}</strong>.{" "}
          {t.auth.sent[state.reason]}
        </p>
        <Button
          variant="link"
          className="h-auto min-h-11 py-2"
          onClick={() => onModeChange("password")}
        >
          {t.auth.backToPassword}
        </Button>
      </div>
    );
  }

  const message =
    state.status === "error"
      ? t.errors[state.error]
      : linkError && mode === "password"
        ? t.auth.linkExpired
        : null;

  return (
    <div
      className={(switched ? "animate-swap-in " : "") + "flex flex-col gap-4"}
    >
      <h2
        id="auth-title"
        tabIndex={-1}
        className="text-center text-lg font-bold"
      >
        {title}
      </h2>
      {!password && (
        <p className="text-center text-sm text-muted-foreground">
          {mode === "reset" ? t.auth.resetHint : t.auth.linkHint}
        </p>
      )}
      <form action={action} className="flex flex-col gap-3">
        <label htmlFor="email" className="text-sm font-semibold">
          {t.auth.email}
        </label>
        <Input
          id="email"
          name="email"
          type="email"
          autoComplete="email"
          placeholder={t.auth.emailPlaceholder}
          required
          ref={emailInput}
          defaultValue={email}
          onChange={(event) => onEmailChange(event.target.value)}
          className="h-11"
        />
        {password && (
          <>
            <div className="flex flex-wrap items-center justify-between">
              <label htmlFor="password" className="text-sm font-semibold">
                {t.auth.password}
              </label>
              {mode === "password" && (
                <button
                  type="button"
                  id="open-reset"
                  onClick={() => onModeChange("reset")}
                  className="min-h-11 text-sm text-muted-foreground underline-offset-4 hover:underline"
                >
                  {t.auth.forgot}
                </button>
              )}
            </div>
            <div className="relative">
              <Input
                id="password"
                name="password"
                type={visible ? "text" : "password"}
                autoComplete={password}
                aria-describedby={
                  mode === "signup" ? "password-min" : undefined
                }
                minLength={mode === "signup" ? 8 : undefined}
                maxLength={72}
                required
                className="h-11 pr-12"
              />
              <Button
                type="button"
                variant="ghost"
                aria-label={visible ? t.auth.hidePassword : t.auth.showPassword}
                onClick={() => setVisible(!visible)}
                className="absolute top-0 right-0 size-11"
              >
                {visible ? <EyeOff /> : <Eye />}
              </Button>
            </div>
            {mode === "signup" && (
              <p id="password-min" className="text-sm text-muted-foreground">
                {t.auth.passwordHelp}
              </p>
            )}
          </>
        )}
        {message && (
          <p role="alert" className="text-sm text-destructive">
            {message}
          </p>
        )}
        <Button
          type="submit"
          size="lg"
          className="h-auto min-h-11 py-2"
          disabled={pending}
        >
          {pending && <Loader2 className="animate-spin" />}
          {t.auth.submit[mode]}
        </Button>
      </form>

      <div className="flex flex-col items-center gap-1 text-sm">
        {mode === "password" ? (
          <>
            <Button
              variant="link"
              className="h-auto min-h-11 py-2"
              id="open-signup"
              onClick={() => onModeChange("signup")}
            >
              {t.auth.noAccount}
            </Button>
            <Button
              variant="link"
              className="h-auto min-h-11 py-2 text-muted-foreground"
              id="open-link"
              onClick={() => onModeChange("link")}
            >
              {linkError ? t.auth.anotherLink : t.auth.magicLink}
            </Button>
          </>
        ) : (
          <Button
            variant="link"
            className="h-auto min-h-11 py-2"
            onClick={() => onModeChange("password")}
          >
            {mode === "signup" ? t.auth.haveAccount : t.auth.backToPassword}
          </Button>
        )}
      </div>
    </div>
  );
}
