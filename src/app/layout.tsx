import type { Metadata } from "next";
import { cookies } from "next/headers";
import "./globals.css";

export const metadata: Metadata = {
  title: "CISO Command Center (synthetic demo)",
  description: "Enterprise cybersecurity operations platform — demonstration with synthetic data",
};

export default async function RootLayout({ children }: LayoutProps<"/">) {
  const theme = (await cookies()).get("theme")?.value === "light" ? "light" : "dark";
  return (
    <html lang="en" className={theme === "dark" ? "dark h-full" : "h-full"} style={{ colorScheme: theme }}>
      <body className="min-h-full antialiased">{children}</body>
    </html>
  );
}
