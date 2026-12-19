import { requirePage } from "@/server/guard";
import { EngineeringView } from "@/server/views/engineering";

export default async function Page() {
  const user = await requirePage("engineering:read");
  return <EngineeringView user={user} title="Network Security" description="Network controls for infrastructure and cloud accounts" assetTypes={["INFRASTRUCTURE", "AWS_ACCOUNT"]} capabilities={["NETWORK", "WAF", "MONITORING"]} domains={["Infrastructure"]} attrCols={[]} />;
}
