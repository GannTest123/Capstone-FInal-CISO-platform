import { requirePage } from "@/server/guard";
import { EngineeringView } from "@/server/views/engineering";

export default async function Page() {
  const user = await requirePage("engineering:read");
  return <EngineeringView user={user} title="Cloud Security" description="AWS accounts and their security capabilities" assetTypes={["AWS_ACCOUNT"]} capabilities={["MONITORING", "CONFIG", "IDENTITY", "ENCRYPTION", "VULN", "IR"]} domains={["Cloud Security"]} attrCols={[{ key: "region", label: "Region" }]} />;
}
