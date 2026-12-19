import { requirePage } from "@/server/guard";
import { EngineeringView } from "@/server/views/engineering";

export default async function Page() {
  const user = await requirePage("engineering:read");
  return <EngineeringView user={user} title="API Security" description="API inventory, authentication and API protection coverage" assetTypes={["API"]} capabilities={["API_SEC", "WAF", "IDENTITY", "MONITORING", "TESTING"]} domains={["API Security", "Application Security"]} attrCols={[{ key: "auth", label: "Auth" }]} />;
}
