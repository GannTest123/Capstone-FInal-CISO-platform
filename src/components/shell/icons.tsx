import {
  LayoutDashboard, BrainCircuit, Gauge, Radar, Presentation, MonitorDot, Siren, Crosshair, Bug, ScanSearch, FlaskConical,
  Server, Cloud, AppWindow, Webhook, KeyRound, Laptop, Network, Workflow, Bot, ListChecks, Scale, ClipboardCheck, FileText,
  ShieldCheck, Handshake, Stamp, LifeBuoy, Wrench, Grid3x3, SearchCheck, TrendingUp, Wallet, Map, Users, Sparkles, Library,
  FileBarChart, Plug, History, UserCog, LockKeyhole, GitBranch, Timer, Settings, Circle, type LucideIcon,
} from "lucide-react";

export const ICONS: Record<string, LucideIcon> = {
  LayoutDashboard, BrainCircuit, Gauge, Radar, Presentation, MonitorDot, Siren, Crosshair, Bug, ScanSearch, FlaskConical,
  Server, Cloud, AppWindow, Webhook, KeyRound, Laptop, Network, Workflow, Bot, ListChecks, Scale, ClipboardCheck, FileText,
  ShieldCheck, Handshake, Stamp, LifeBuoy, Wrench, Grid3x3, SearchCheck, TrendingUp, Wallet, Map, Users, Sparkles, Library,
  FileBarChart, Plug, History, UserCog, LockKeyhole, GitBranch, Timer, Settings,
};
export const Icon = ({ name, className }: { name: string; className?: string }) => {
  const C = ICONS[name] ?? Circle;
  return <C className={className} aria-hidden />;
};
