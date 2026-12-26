import Link from "next/link";
import { Logo } from "@/components/logo";
import { AccountMenu } from "@/components/shell/account-menu";
import { BottomNav, SideNav } from "@/components/shell/nav";
import { SignOutButton } from "@/components/shell/sign-out-button";
import { requireUser } from "@/lib/auth/user";

export default async function AppLayout({ children }: { children: React.ReactNode }) {
  const user = await requireUser();
  return (
    <div className="lg:grid lg:min-h-dvh lg:grid-cols-[15rem_minmax(0,1fr)]">
      <a href="#content" className="sr-only z-50 rounded-md bg-surface p-3 focus:not-sr-only focus:fixed focus:top-2 focus:left-2">
        Skip to content
      </a>
      <aside className="on-nav sticky top-0 hidden h-dvh flex-col gap-8 overflow-y-auto bg-nav px-3 py-5 text-nav-text lg:flex">
        <Link href="/dashboard" className="px-3 text-white">
          <Logo />
        </Link>
        <SideNav />
        <div className="border-t border-nav-active pt-3">
          <p className="truncate px-3 pb-1 text-xs">{user.email}</p>
          <SignOutButton className="w-full justify-start px-3 text-nav-text hover:bg-nav-active hover:text-white" />
        </div>
      </aside>
      <header className="on-nav flex h-14 items-center justify-between bg-nav px-4 text-white lg:hidden">
        <Link href="/dashboard" aria-label="MasterPrep home">
          <Logo />
        </Link>
        <AccountMenu email={user.email} />
      </header>
      <main id="content" tabIndex={-1} className="mx-auto flex w-full max-w-6xl flex-col gap-6 px-4 pt-6 pb-24 outline-none lg:px-10 lg:py-10">
        {children}
      </main>
      <BottomNav />
    </div>
  );
}
