import Link from "next/link";
export default function NotFound() {
  return <div className="glass rounded-[20px] p-8 text-center"><h2 className="text-[18px] font-bold">Record not found</h2><Link className="text-accent" href="/executive/overview">Back to overview</Link></div>;
}
