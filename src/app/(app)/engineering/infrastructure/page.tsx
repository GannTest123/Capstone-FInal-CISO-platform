import { requirePage } from "@/server/guard";
import { EngineeringView } from "@/server/views/engineering";

export default async function Page() {
  const user = await requirePage("engineering:read");
  return <EngineeringView user={user} title="Infrastructure Security" description="Servers, network appliances and databases" assetTypes={["INFRASTRUCTURE", "DATABASE"]} capabilities={["VULN", "MONITORING", "CONFIG", "NETWORK", "BACKUP", "ENCRYPTION"]} domains={["Infrastructure", "Data Protection"]} attrCols={[{ key: "containsPII", label: "Contains PII" }]} />;
}
