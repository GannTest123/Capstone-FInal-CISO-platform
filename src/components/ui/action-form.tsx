"use client";
import { useActionState } from "react";
import { btnPrimary } from "./primitives";

type Result = { ok?: boolean; error?: string; created?: number; errors?: string[]; message?: string } | undefined;

/** A form bound to a server action; shows the action's error or success message. */
export function ActionForm({ action, children, submit = "Save", className, okText = "Saved" }: {
  action: (prev: Result, form: FormData) => Promise<Result>; children: React.ReactNode; submit?: string; className?: string; okText?: string;
}) {
  const [state, run, pending] = useActionState(action, undefined);
  return (
    <form action={run} className={className ?? "space-y-2"}>
      {children}
      <div className="flex flex-wrap items-center gap-2">
        <button className={btnPrimary} disabled={pending}>{pending ? "Working…" : submit}</button>
        {state?.error && <span role="alert" className="text-[13px] text-bad">{state.error}</span>}
        {state?.ok && <span className="text-[13px] text-ok">{state.message ?? (state.created !== undefined ? `Imported ${state.created} records` : okText)}</span>}
      </div>
      {state?.errors && state.errors.length > 0 && <ul className="text-[12px] text-warn">{state.errors.map((e) => <li key={e}>{e}</li>)}</ul>}
    </form>
  );
}
