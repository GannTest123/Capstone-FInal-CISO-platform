import { requirePage } from "@/server/guard";
import { PageHeader } from "@/components/ui/primitives";
import { ChatWorkspace } from "@/server/views/chat";

export default async function DeputyCiso({ searchParams }: PageProps<"/executive/deputy-ciso">) {
  const user = await requirePage("agent:use");
  const sp = await searchParams;
  return (
    <div className="space-y-3">
      <PageHeader title="AI Deputy CISO" description="Plans the review, delegates to specialist agents (GRC, Data Privacy, Third-Party and others), and consolidates cited recommendations. The Audit Challenger checks every finding's grounding." />
      <ChatWorkspace user={user} base="/executive/deputy-ciso" defaultAgents={["DEPUTY_CISO"]} conversationId={typeof sp.c === "string" ? sp.c : undefined} initialQuestion={typeof sp.q === "string" ? sp.q : undefined} />
    </div>
  );
}
