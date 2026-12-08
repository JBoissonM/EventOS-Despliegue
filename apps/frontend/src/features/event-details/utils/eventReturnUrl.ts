const PENDING_RETURN_PATH_KEY = "eventos:pendingReturnTo";

export function getEventReturnPath(value: string | null | undefined): string | null {
  if (!value) return null;

  const validPath =
    /^\/eventos\/(?:[1-9]\d*(?:\/actividades\/[1-9]\d*(?:\/reservar)?)?|privado\/[a-zA-Z0-9-]+)\/?$/.test(
      value,
    );
  return validPath ? value.replace(/\/$/, "") : null;
}

export function savePendingReturnPath(value: string | null | undefined): void {
  if (typeof window === "undefined") return;
  const validPath = getEventReturnPath(value);
  if (validPath) {
    window.sessionStorage.setItem(PENDING_RETURN_PATH_KEY, validPath);
  }
}

export function readPendingReturnPath(): string | null {
  if (typeof window === "undefined") return null;
  return getEventReturnPath(window.sessionStorage.getItem(PENDING_RETURN_PATH_KEY));
}

export function clearPendingReturnPath(): void {
  if (typeof window === "undefined") return;
  window.sessionStorage.removeItem(PENDING_RETURN_PATH_KEY);
}

export function getAuthPathWithReturnUrl(
  authPath: "/login" | "/registro",
  returnPath: string | null,
): string {
  const validReturnPath = getEventReturnPath(returnPath);
  if (!validReturnPath) return authPath;

  const searchParams = new URLSearchParams({ returnTo: validReturnPath });
  return `${authPath}?${searchParams.toString()}`;
}
