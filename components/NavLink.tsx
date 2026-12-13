'use client';
import Link from 'next/link';
import { usePathname } from 'next/navigation';

export function NavLink({ href, children, badge }: { href: string; children: React.ReactNode; badge?: number }) {
  const p = usePathname();
  const root = ['/admin', '/client', '/importateur'].includes(href);
  const active = root ? p === href : p === href || p.startsWith(href + '/');
  return (
    <Link
      href={href}
      className={`flex items-center justify-between rounded-xl px-3 py-2 text-sm font-medium transition ${
        active ? 'bg-brand-600 text-white shadow-sm' : 'text-ink-soft hover:bg-slate-100 hover:text-ink'
      }`}
    >
      <span>{children}</span>
      {badge ? (
        <span className={`rounded-full px-2 text-xs font-bold ${active ? 'bg-white/25 text-white' : 'bg-red-500 text-white'}`}>{badge}</span>
      ) : null}
    </Link>
  );
}

export function MobileMenu({ children }: { children: React.ReactNode }) {
  return (
    <details className="group lg:hidden">
      <summary className="btn-secondary btn-sm cursor-pointer list-none">Menu</summary>
      <div className="absolute left-0 right-0 top-full z-40 border-b border-slate-200 bg-white p-3 shadow-lg">{children}</div>
    </details>
  );
}
