import Link from "next/link";
export default async function Forbidden({ searchParams }: PageProps<"/forbidden">) {
  const { need } = await searchParams;
  return (
    <main className="flex min-h-screen items-center justify-center p-4">
      <div className="max-w-md rounded-md border bg-panel p-5 text-center">
        <h1 className="text-base font-semibold">Not authorised</h1>
        <p className="mt-1 text-[12px] text-muted">Your role does not include the permission <span className="font-mono">{String(need ?? "")}</span>. Access is enforced on the server.</p>
        <Link href="/executive/overview" className="mt-3 inline-block text-accent hover:underline">Back to overview</Link>
      </div>
    </main>
  );
}
