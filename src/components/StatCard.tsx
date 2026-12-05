import Link from "next/link";
import { Icon, type IconName } from "@/components/Icon";

export function StatCard({
  label,
  value,
  hint,
  icon,
  href,
}: {
  label: string;
  value: React.ReactNode;
  hint?: React.ReactNode;
  icon: IconName;
  href?: string;
}) {
  const body = (
    <>
      <div className="flex items-start justify-between gap-3">
        <p className="text-xs font-semibold uppercase text-slate-500">{label}</p>
        <span className="flex size-10 shrink-0 items-center justify-center rounded-xl bg-brand-100 text-brand-700">
          <Icon name={icon} />
        </span>
      </div>
      <div className="mt-1 text-2xl font-bold text-slate-900">{value}</div>
      {hint && <div className="mt-1 text-xs text-slate-600">{hint}</div>}
    </>
  );

  return href ? (
    <Link href={href} className="card block p-4 hover:border-brand-600">
      {body}
    </Link>
  ) : (
    <div className="card p-4">{body}</div>
  );
}
