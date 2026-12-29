"use client";

import { useActionState } from "react";
import { Loader2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { useT } from "@/i18n/provider";
import { updatePassword, type PasswordState } from "@/app/[lang]/login/actions";

export function NewPasswordForm() {
  const t = useT();
  const [state, action, pending] = useActionState<PasswordState, FormData>(
    updatePassword,
    { status: "idle" },
  );

  return (
    <form action={action} className="flex flex-col gap-3">
      <label htmlFor="password" className="text-sm font-semibold">
        {t.auth.newPassword}
      </label>
      <Input
        id="password"
        name="password"
        type="password"
        autoComplete="new-password"
        aria-describedby="password-min"
        minLength={8}
        maxLength={72}
        required
        className="h-11"
      />
      <p id="password-min" className="text-sm text-muted-foreground">
        {t.auth.passwordPlaceholder}
      </p>
      <label htmlFor="confirm" className="text-sm font-semibold">
        {t.auth.repeatPassword}
      </label>
      <Input
        id="confirm"
        name="confirm"
        type="password"
        autoComplete="new-password"
        minLength={8}
        maxLength={72}
        required
        className="h-11"
      />
      {state.status === "error" && (
        <p role="alert" className="text-sm text-destructive">
          {t.errors[state.error]}
        </p>
      )}
      <Button type="submit" size="lg" className="h-11" disabled={pending}>
        {pending && <Loader2 className="animate-spin" />}
        {t.auth.saveAndSignIn}
      </Button>
    </form>
  );
}
