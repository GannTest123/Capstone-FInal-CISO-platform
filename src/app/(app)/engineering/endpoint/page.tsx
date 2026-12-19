import { requirePage } from "@/server/guard";
import { EngineeringView } from "@/server/views/engineering";

export default async function Page() {
  const user = await requirePage("engineering:read");
  return <EngineeringView user={user} title="Endpoint Security" description="Endpoint fleet: EDR, DLP, configuration and encryption" assetTypes={["ENDPOINT"]} capabilities={["ENDPOINT", "DLP", "VULN", "CONFIG", "ENCRYPTION"]} domains={["Endpoint Security"]} attrCols={[{ key: "os", label: "OS" }]} />;
}
