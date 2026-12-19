import Link from "next/link";
export default function NotFound() {
  return <div className="rounded-md border p-6 text-center"><h2 className="font-semibold">Record not found</h2><Link className="text-accent" href="/executive/overview">Back to overview</Link></div>;
}
