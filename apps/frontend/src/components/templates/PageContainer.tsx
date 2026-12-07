import type { ReactNode } from "react";

type PageContainerProps = {
  children: ReactNode;
};

export function PageContainer({
                                children,
                              }: PageContainerProps) {
  return (
    <div className="mx-auto w-full min-w-0 max-w-7xl font-merriweather">
      {children}
    </div>
  );
}