import { requirePage } from "@/server/guard";
import { EngineeringView } from "@/server/views/engineering";

export default async function Page() {
  const user = await requirePage("engineering:read");
  return <EngineeringView user={user} title="Identity and Access Management" description="Identity protection coverage across applications, AWS accounts, APIs and databases" assetTypes={["APPLICATION", "AWS_ACCOUNT", "API", "DATABASE"]} capabilities={["IDENTITY"]} domains={["Identity"]} attrCols={[]} />;
}
