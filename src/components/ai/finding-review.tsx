import { ActionForm } from "@/components/ui/action-form";
import { reviewAgentFinding } from "@/app/actions/agents";
import { input } from "@/components/ui/primitives";

export function FindingReview({ id }: { id: string }) {
  return (
    <ActionForm action={reviewAgentFinding} submit="Record" className="flex flex-wrap items-center gap-1">
      <input type="hidden" name="id" value={id} />
      <select name="decision" className={`${input} w-auto`} aria-label="Decision"><option value="APPROVE">Approve → create task</option><option value="REJECT">Reject</option></select>
      <input name="dueDays" type="number" min={1} max={365} defaultValue={30} className={`${input} w-16`} aria-label="Due in days" title="Task due in days" />
    </ActionForm>
  );
}
