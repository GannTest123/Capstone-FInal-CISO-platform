"use client";
import { useActionState } from "react";
import { login } from "@/app/actions/auth";
import { btnPrimary, input, label } from "@/components/ui/primitives";

export function LoginForm() {
  const [state, action, pending] = useActionState(login, undefined);
  return (
    <form action={action} className="space-y-3">
      <div><label className={label} htmlFor="email">Email</label><input id="email" name="email" type="email" autoComplete="username" required className={input} defaultValue="ciso@demo.bank" /></div>
      <div><label className={label} htmlFor="password">Password</label><input id="password" name="password" type="password" autoComplete="current-password" required className={input} /></div>
      {state?.error && <p role="alert" className="text-[12px] text-bad">{state.error}</p>}
      <button className={btnPrimary + " w-full justify-center py-1.5"} disabled={pending}>{pending ? "Signing in…" : "Sign in"}</button>
    </form>
  );
}
