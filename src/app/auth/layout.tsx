import Link from "next/link";
import { LogoMark } from "@/components/logo";

export default function AuthLayout({ children }: { children: React.ReactNode }) {
  return (
    <main className="mx-auto flex min-h-dvh w-full max-w-sm flex-col justify-center gap-8 px-4 py-10">
      <Link href="/" className="flex items-center gap-2.5 self-start">
        <LogoMark />
        <span className="font-title text-lg font-semibold">MasterPrep</span>
      </Link>
      {children}
    </main>
  );
}
