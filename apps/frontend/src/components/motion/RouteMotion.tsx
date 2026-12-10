import { useLayoutEffect } from "react";
import { useLocation } from "react-router";

const reducedMotionQuery = "(prefers-reduced-motion: reduce)";

export function RouteMotion() {
  const { pathname } = useLocation();

  useLayoutEffect(() => {
    const root = document.documentElement;
    const scanner = /^\/escanear-boleto(?:\/|$)/.test(pathname);
    const ticket = /^\/asistente\/boletos\/[^/]+\/?$/.test(pathname);
    const reservation = /\/reservar\/?$/.test(pathname);
    root.toggleAttribute("data-eventos-motion-paused", scanner);

    const preference = window.matchMedia(reducedMotionQuery);
    let animation: Animation | undefined;
    const cancelAnimation = () => animation?.cancel();
    const handlePreferenceChange = () => {
      if (preference.matches) cancelAnimation();
    };

    if (!scanner && !ticket && !reservation && !preference.matches) {
      const page = document.querySelector<HTMLElement>("main[data-eventos-motion-page]");
      if (page && typeof page.animate === "function" && !document.querySelector('dialog[open], [role="dialog"][aria-modal="true"]')) {
        animation = page.animate(
          [{ opacity: 0.88 }, { opacity: 1 }],
          { duration: 230, easing: "cubic-bezier(0.22, 1, 0.36, 1)" },
        );
      }
    }

    preference.addEventListener("change", handlePreferenceChange);
    return () => {
      cancelAnimation();
      preference.removeEventListener("change", handlePreferenceChange);
      root.removeAttribute("data-eventos-motion-paused");
    };
  }, [pathname]);

  return null;
}
