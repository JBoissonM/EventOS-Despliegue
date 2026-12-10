if (import.meta.env.PROD && "serviceWorker" in navigator && window.isSecureContext) {
  const register = () => {
    void navigator.serviceWorker.register(`${import.meta.env.BASE_URL}eventos-sw.js`, { scope: import.meta.env.BASE_URL }).catch(() => undefined);
  };
  if (document.readyState === "complete") register();
  else window.addEventListener("load", register, { once: true });
}
