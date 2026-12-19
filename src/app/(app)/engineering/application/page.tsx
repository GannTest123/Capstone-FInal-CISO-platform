import { requirePage } from "@/server/guard";
import { EngineeringView } from "@/server/views/engineering";

export default async function Page() {
  const user = await requirePage("engineering:read");
  return <EngineeringView user={user} title="Application Security" description="Business applications" assetTypes={["APPLICATION"]} capabilities={["WAF", "TESTING", "VULN", "MONITORING", "IDENTITY", "ENCRYPTION"]} domains={["Application Security"]} attrCols={[{ key: "language", label: "Language" }]} />;
}
