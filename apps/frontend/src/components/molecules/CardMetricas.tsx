import type { ReactNode } from "react";
import { Link } from "react-router";
import { ArrowRight } from "lucide-react";

export interface CardMetricasProps {
  titulo: string;
  children: ReactNode;
  className?: string;
  to?: string;
  subtitle?: string;
  actionLabel?: string;
  icon?: ReactNode;
}

export function CardMetricas({
  titulo,
  children,
  className = "",
  to,
  subtitle,
  actionLabel,
  icon,
}: CardMetricasProps) {
  if (to) {
    return (
      <Link
        to={to}
        className={`eventos-motion-card group flex w-full flex-col justify-between gap-4 rounded-xl border border-eventos-panel-border bg-white p-5 shadow-sm transition-all hover:border-eventos-primary hover:shadow-md focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-eventos-primary sm:p-6 ${className}`}
      >
        <div className="flex items-start justify-between gap-3">
          <div className="min-w-0 space-y-1">
            <span className="block font-merriweather text-base font-bold text-eventos-ink sm:text-lg">
              {titulo}
            </span>
            {subtitle && (
              <span className="block text-sm text-eventos-muted-text">
                {subtitle}
              </span>
            )}
          </div>
          {icon && (
            <span
              aria-hidden="true"
              className="inline-flex size-10 shrink-0 items-center justify-center rounded-lg bg-eventos-primary-light text-eventos-primary"
            >
              {icon}
            </span>
          )}
        </div>

        <div className="flex items-end justify-between gap-3 border-t border-eventos-divider pt-3">
          <div>{children}</div>
          <span className="inline-flex items-center gap-1.5 text-sm font-semibold text-eventos-primary group-hover:underline">
            <span>{actionLabel ?? "Consultar"}</span>
            <ArrowRight size={18} aria-hidden="true" />
          </span>
        </div>
      </Link>
    );
  }

  return (
    <div
      id="contenedorCard"
      className={`eventos-motion-card mx-auto w-full max-w-7xl grid grid-cols-1 gap-5 justify-items-center border border-gray-200 w-[15rem] sm:w-fit p-5 bg-white shadow-sm rounded-md ${className}`}
    >
      <span className="font-merriweather font-medium text-base md:text-2xl text-center">
        {titulo}
      </span>
      {children}
    </div>
  );
}
