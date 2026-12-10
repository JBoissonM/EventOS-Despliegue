import { useEffect, useMemo, useRef, useState } from "react";
import {
  Navigate,
  useLocation,
  useMatch,
  useNavigationType,
  useSearchParams,
} from "react-router";
import { esFechaCalendarioValida } from "../../../components/atoms/DateInput/DateInput";
import { CatalogEventCard } from "../components/CatalogEventCard";
import { CatalogShowcase } from "../components/CatalogShowcase";
import { CatalogExplorer } from "../components/CatalogExplorer";
import { useEventCatalog } from "../hooks/useEventCatalog";
import { PageHeader } from "../../../components/organisms/PageHeader/PageHeader";
import {
  nextCatalogRefreshDelay,
  visibleEvents,
  type DateFilter,
} from "../utils/catalogFilters";
import { PageContainer } from "../../../components/templates/PageContainer";
import { SearchField } from "../../../components/molecules/SearchField";
import { FilterDropdown, type FilterOption } from "../../../components/molecules/FilterDropdown";
import { DateRangeFields } from "../../../components/molecules/DateRangeFields";
import { ClearFiltersButton } from "../../../components/molecules/ClearFiltersButton";
import { FeedbackNotice } from "../../../components/molecules/FeedbackNotice";
import { Pagination } from "../../../components/molecules/Pagination";
import { PageState } from "../../../components/organisms/PageState/PageState";

import { ApiError, apiRequest } from "../../../lib/apiClient";

const dateOptions: FilterOption[] = [
  { value: "proximos", label: "Próximos 7 días" },
  { value: "mes_actual", label: "Este mes" },
  { value: "mes_siguiente", label: "Próximo mes" },
  { value: "personalizado", label: "Rango personalizado" },
];

type CatalogFilterKey = "q" | "periodo" | "espacio" | "desde" | "hasta";

function isDateFilter(value: string | null): value is DateFilter {
  return (
    value === "todas" ||
    value === "proximos" ||
    value === "mes_actual" ||
    value === "mes_siguiente" ||
    value === "personalizado"
  );
}

function readIsoDate(value: string | null): string {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(value ?? "");

  if (!match) {
    return "";
  }

  const year = Number(match[1]);
  const month = Number(match[2]);
  const day = Number(match[3]);

  return esFechaCalendarioValida(year, month, day) ? match[0] : "";
}

const catalogScrollPrefix = "eventos:catalog:scroll:";
const catalogPendingReturnKey = "eventos:catalog:pending-return";

function shouldRestoreCatalogScroll(state: unknown): boolean {
  return (
    typeof state === "object" &&
    state !== null &&
    !Array.isArray(state) &&
    (state as Record<string, unknown>).restoreCatalogScroll === true
  );
}

export function EventCatalogPage() {
  const location = useLocation();

  return location.pathname === "/cartelera"
    ? <PublicCatalogEntry />
    : <EventCatalogContent />;
}

function PublicCatalogEntry() {
  const location = useLocation();
  const [token, setToken] = useState(() => localStorage.getItem("token"));
  const [attempt, setAttempt] = useState(0);
  const [validation, setValidation] = useState<{
    token: string;
    result: "assistant" | "public" | "error";
  } | null>(null);

  useEffect(() => {
    const syncSession = (event: StorageEvent) => {
      if (event.key === "token" || event.key === null) {
        setToken(localStorage.getItem("token"));
      }
    };

    window.addEventListener("storage", syncSession);
    return () => window.removeEventListener("storage", syncSession);
  }, []);

  useEffect(() => {
    if (!token) return;

    const controller = new AbortController();

    void apiRequest<{ idUsuario: number; tipoCuenta: string }>(
      "usuarios/perfil",
      {
        headers: { Authorization: `Bearer ${token}` },
        signal: controller.signal,
      },
    ).then((profile) => {
      if (controller.signal.aborted) return;

      if (localStorage.getItem("token") !== token) {
        setToken(localStorage.getItem("token"));
        return;
      }

      if (
        !profile ||
        !Number.isInteger(profile.idUsuario) ||
        profile.idUsuario <= 0 ||
        typeof profile.tipoCuenta !== "string"
      ) {
        throw new Error("Perfil inválido.");
      }

      const assistant = [
        "Asistente",
        "Usuario Externo",
        "Usuario Interno",
      ].includes(profile.tipoCuenta);

      setValidation({
        token,
        result: assistant ? "assistant" : "public",
      });
    }).catch((error: unknown) => {
      if (controller.signal.aborted) return;

      if (localStorage.getItem("token") !== token) {
        setToken(localStorage.getItem("token"));
        return;
      }

      if (
        error instanceof ApiError &&
        (error.status === 401 || error.status === 403)
      ) {
        localStorage.removeItem("token");
        localStorage.removeItem("usuario");
        setToken(null);
        return;
      }

      setValidation({ token, result: "error" });
    });

    return () => controller.abort();
  }, [token, attempt]);

  if (!token) return <EventCatalogContent />;

  if (!validation || validation.token !== token) {
    return <PageState variant="loading" title="Verificando sesión..." />;
  }

  if (validation.result === "assistant") {
    return (
      <Navigate
        to={{
          pathname: "/asistente/cartelera",
          search: location.search,
          hash: location.hash,
        }}
        state={location.state}
        replace
      />
    );
  }

  if (validation.result === "error") {
    return (
      <PageState
        variant="error"
        title="No fue posible verificar tu sesión"
        description="Comprueba tu conexión e inténtalo de nuevo."
        action={
          <button
            type="button"
            onClick={() => {
              setValidation(null);
              setAttempt((value) => value + 1);
            }}
            className="rounded-md bg-eventos-primary px-5 py-2 font-semibold text-eventos-on-primary focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-eventos-primary"
          >
            Reintentar
          </button>
        }
      />
    );
  }

  return <EventCatalogContent />;
}

function EventCatalogContent() {
  const { events, status, error, retry, failedCount } = useEventCatalog();
  const [clockNow, setClockNow] = useState(() => Date.now());
  const [searchParams, setSearchParams] = useSearchParams();
  const location = useLocation();

  const navigationType = useNavigationType();
  const restoredLocationRef = useRef<string | null>(null);

  const catalogUrl = `${location.pathname}${location.search}`;
  const catalogScrollKey = `${catalogScrollPrefix}${catalogUrl}`;

  const search = searchParams.get("q") ?? "";
  const period = searchParams.get("periodo");
  const dateFilter: DateFilter = isDateFilter(period) ? period : "todas";
  const venue = searchParams.get("espacio") ?? "";
  const rawView = searchParams.get("vista");
  const catalogView = rawView === "agenda" || rawView === "mapa" ? rawView : "tarjetas";

  const rangeStart =
    dateFilter === "personalizado"
      ? readIsoDate(searchParams.get("desde"))
      : "";

  const rangeEnd =
    dateFilter === "personalizado"
      ? readIsoDate(searchParams.get("hasta"))
      : "";

  const rawPage = Number(searchParams.get("pagina") ?? "1");
  const currentPage =
    Number.isInteger(rawPage) && rawPage > 0 ? rawPage : 1;
  const PAGE_SIZE = 9;

  const invalidDateRange =
    dateFilter === "personalizado" &&
    rangeStart !== "" &&
    rangeEnd !== "" &&
    rangeStart > rangeEnd;

  useEffect(() => {
    const next = new URLSearchParams(searchParams);
    let changed = false;

    for (const key of ["desde", "hasta"] as const) {
      const value = next.get(key);

      if (
        value !== null &&
        (dateFilter !== "personalizado" || readIsoDate(value) !== value)
      ) {
        next.delete(key);
        changed = true;
      }
    }

    if (changed) {
      setSearchParams(next, {
        replace: true,
        preventScrollReset: true,
      });
    }
  }, [dateFilter, searchParams, setSearchParams]);

  const updateFilters = (
    changes: Partial<Record<CatalogFilterKey, string>>,
  ) => {
    const next = new URLSearchParams(searchParams);

    for (const [key, value] of Object.entries(changes)) {
      if (value) {
        next.set(key, value);
      } else {
        next.delete(key);
      }
    }

    next.delete("pagina");

    setSearchParams(next, {
      replace: true,
      preventScrollReset: true,
    });
  };

  const setCatalogPage = (page: number) => {
    const next = new URLSearchParams(searchParams);
    if (page <= 1) {
      next.delete("pagina");
    } else {
      next.set("pagina", String(page));
    }
    setSearchParams(next, {
      replace: false,
      preventScrollReset: false,
    });
  };

  const saveCatalogScroll = () => {
    try {
      sessionStorage.setItem(catalogScrollKey, String(window.scrollY));
      sessionStorage.setItem(catalogPendingReturnKey, catalogUrl);
    } catch {
      return;
    }
  };

  useEffect(() => {
    let timeoutId: number | undefined;

    const updateClock = () => {
      const now = Date.now();

      setClockNow(now);

      if (timeoutId !== undefined) {
        window.clearTimeout(timeoutId);
      }

      const delay = nextCatalogRefreshDelay(events, new Date(now));

      timeoutId = window.setTimeout(updateClock, delay);
    };

    const handleVisibilityChange = () => {
      if (document.visibilityState === "visible") {
        updateClock();
      }
    };

    updateClock();

    window.addEventListener("focus", updateClock);
    document.addEventListener("visibilitychange", handleVisibilityChange);

    return () => {
      if (timeoutId !== undefined) {
        window.clearTimeout(timeoutId);
      }

      window.removeEventListener("focus", updateClock);
      document.removeEventListener("visibilitychange", handleVisibilityChange);
    };
  }, [events]);

  const venues = useMemo(() => {
    const currentEvents = visibleEvents(
      events,
      "",
      "todas",
      "",
      "",
      "",
      new Date(clockNow),
    );

    return [
      ...new Set(
        currentEvents.flatMap((event) =>
          (event.subEventos ?? [])
            .map((activity) => activity.recinto?.nombre)
            .filter((name): name is string => Boolean(name)),
        ),
      ),
    ].sort((a, b) => a.localeCompare(b, "es"));
  }, [events, clockNow]);

  const filteredEvents = useMemo(
    () =>
      visibleEvents(
        events,
        search,
        dateFilter,
        venue,
        rangeStart,
        rangeEnd,
        new Date(clockNow),
      ),
    [
      events,
      search,
      dateFilter,
      venue,
      rangeStart,
      rangeEnd,
      clockNow,
    ],
  );

  const hasFilters = search.trim() !== "" || dateFilter !== "todas" || venue !== "";

  const resetFilters = () => {
    const next = new URLSearchParams(searchParams);

    for (const key of ["q", "periodo", "espacio", "desde", "hasta", "pagina"]) {
      next.delete(key);
    }

    setSearchParams(next, {
      replace: true,
      preventScrollReset: true,
    });
  };

  const isAssistantCatalog = useMatch("/asistente/cartelera") !== null;

  useEffect(() => {
    if (
      status !== "success" ||
      restoredLocationRef.current === location.key
    ) {
      return;
    }

    let pendingReturn: string | null;
    let savedPosition: string | null;

    try {
      pendingReturn = sessionStorage.getItem(catalogPendingReturnKey);
      savedPosition = sessionStorage.getItem(catalogScrollKey);
    } catch {
      return;
    }

    const restoreRequested = shouldRestoreCatalogScroll(location.state);

    const returningWithBrowser =
      navigationType === "POP" && pendingReturn === catalogUrl;

    if (!restoreRequested && !returningWithBrowser) {
      if (pendingReturn === catalogUrl) {
        try {
          sessionStorage.removeItem(catalogPendingReturnKey);
        } catch {
          return;
        }
      }

      return;
    }

    if (savedPosition === null) {
      return;
    }

    const position = Number(savedPosition);

    if (!Number.isFinite(position) || position < 0) {
      return;
    }

    const frame = window.requestAnimationFrame(() => {
      window.scrollTo({
        top: position,
        behavior: "instant",
      });

      restoredLocationRef.current = location.key;

      try {
        if (
          sessionStorage.getItem(catalogPendingReturnKey) === catalogUrl
        ) {
          sessionStorage.removeItem(catalogPendingReturnKey);
        }
      } catch {
        return;
      }
    });

    return () => window.cancelAnimationFrame(frame);
  }, [
    catalogScrollKey,
    catalogUrl,
    location.key,
    location.state,
    navigationType,
    status,
  ]);

  return (
    <PageContainer>
      <div
        className={
          dateFilter === "personalizado"
            ? "mb-4 flex flex-col gap-6 xl:flex-row xl:items-start xl:justify-between"
            : "mb-6 flex flex-col gap-6 lg:mb-8 xl:flex-row xl:items-start xl:justify-between"
        }
      >
      <div className="min-w-0 xl:max-w-sm xl:shrink-0">
          <PageHeader
            title="Cartelera de Eventos"
            description="Explora los próximos eventos y actividades."
            back={
              isAssistantCatalog
                ? {
                  to: "/menu-asistente",
                  label: "Volver al menú principal",
                }
                : undefined
            }
          />
        </div>

        <div className="w-full min-w-0 space-y-3 xl:max-w-5xl">
          <SearchField
            value={search}
            onChange={(value) => updateFilters({ q: value })}
          />

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <div className="min-w-0">
              <FilterDropdown
                label="Fecha"
                allLabel="Todas las fechas"
                allValue="todas"
                value={dateFilter}
                options={dateOptions}
                onChange={(value) => {
                  if (!isDateFilter(value)) {
                    return;
                  }

                  updateFilters({
                    periodo: value === "todas" ? "" : value,
                    desde: value === "personalizado" ? rangeStart : "",
                    hasta: value === "personalizado" ? rangeEnd : "",
                  });
                }}
              />
            </div>

            <div className="min-w-0">
              <FilterDropdown
                label="Espacio"
                allLabel="Todos los espacios"
                value={venue}
                options={[
                  ...venues.map((name) => ({
                    value: name,
                    label: name,
                  })),
                  ...(venue && !venues.includes(venue)
                    ? [{ value: venue, label: venue }]
                    : []),
                ]}
                onChange={(value) => updateFilters({ espacio: value })}
              />
            </div>
          </div>
        </div>
      </div>

      {dateFilter === "personalizado" && (
        <DateRangeFields
          startDate={rangeStart}
          endDate={rangeEnd}
          onStartDateChange={(value) => updateFilters({ desde: value })}
          onEndDateChange={(value) => updateFilters({ hasta: value })}
          className="mb-3"
        />
      )}

      {hasFilters && (
        <div className="mb-6 flex justify-end">
          <ClearFiltersButton onClick={resetFilters} />
        </div>
      )}

      {status === "success" && invalidDateRange && (
        <div className="mb-6">
          <FeedbackNotice
            variant="warning"
            title="Rango de fechas inválido"
          >
            <p>
              La fecha de inicio no puede ser posterior a la fecha de fin.
              Corrige las fechas para consultar los eventos.
            </p>
          </FeedbackNotice>
        </div>
      )}

      {status === "loading" && (
        <PageState
          variant="loading"
          title="Cargando eventos próximos..."
        />
      )}

      {status === "error" && (
        <PageState
          variant="error"
          title="No se pudo cargar la cartelera"
          description={error}
          action={
            <button
              type="button"
              onClick={retry}
              className="inline-flex min-h-11 cursor-pointer items-center justify-center rounded-md bg-eventos-primary px-5 py-2.5 text-base font-semibold text-eventos-on-primary hover:bg-eventos-action-hover focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-eventos-primary sm:min-h-10 sm:py-2 sm:text-sm"
            >
              Reintentar
            </button>
          }
        />
      )}

      {status === "success" && failedCount > 0 && (
        <div className="mb-6">
          <FeedbackNotice
            variant="warning"
            title="No se pudieron cargar todos los eventos"
            action={
              <button
                type="button"
                onClick={retry}
                className="inline-flex min-h-11 cursor-pointer items-center justify-center rounded-md bg-eventos-primary px-4 py-2 text-base font-semibold text-eventos-on-primary hover:bg-eventos-action-hover focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-eventos-primary sm:min-h-10 sm:text-sm"
              >
                Reintentar carga
              </button>
            }
          >
            <p>
              {failedCount === 1
                ? "No se pudo recuperar la información de un evento."
                : `No se pudo recuperar la información de ${failedCount} eventos.`}{" "}
              Puedes consultar los eventos disponibles o intentar cargar nuevamente.
            </p>
          </FeedbackNotice>
        </div>
      )}

      {status === "success" &&
        !invalidDateRange &&
        filteredEvents.length === 0 &&
        (events.length > 0 || failedCount === 0) && (
          <PageState
            variant="empty"
            title={
              events.length === 0 || !hasFilters
                ? failedCount > 0
                  ? "No hay eventos próximos entre los eventos cargados"
                  : "No hay eventos próximos"
                : failedCount > 0
                  ? "No hay coincidencias entre los eventos cargados"
                  : "No encontramos eventos con esos filtros"
            }
          />
        )}

      {status === "success" && !invalidDateRange && filteredEvents.length > 0 && (
        <>
          <div className="mb-4 flex flex-wrap gap-2" role="group" aria-label="Vista de cartelera">
            {([ ["tarjetas", "Cartelera"], ["agenda", "Agenda"], ["mapa", "Mapa de espacios"] ] as const).map(([value, label]) => (
              <button type="button" key={value} aria-pressed={catalogView === value}
                className={`min-h-11 rounded-lg border px-4 py-2 text-sm font-semibold ${catalogView === value ? "border-eventos-primary bg-eventos-primary text-eventos-on-primary" : "border-eventos-panel-border bg-eventos-surface text-eventos-ink"}`}
                onClick={() => {
                  const next = new URLSearchParams(searchParams);
                  if (value === "tarjetas") next.delete("vista"); else next.set("vista", value);
                  next.delete("pagina");
                  setSearchParams(next, { replace: true, preventScrollReset: true });
                }}>{label}</button>
            ))}
          </div>
          {catalogView !== "tarjetas" ? (
            <CatalogExplorer events={filteredEvents} mode={catalogView} returnTo={catalogUrl} onOpen={saveCatalogScroll} />
          ) : (
            <>
              {!hasFilters && currentPage === 1 && (
                <CatalogShowcase
                  key={filteredEvents.slice(0, 5).map((event) => event.idEvento).join("-")}
                  events={filteredEvents.slice(0, 5)}
                  catalogReturnTo={catalogUrl}
                  onOpenDetails={saveCatalogScroll}
                />
              )}
              <div className="eventos-catalog-summary">
                <h2>{hasFilters ? "Resultados de búsqueda" : "Explora los eventos"}</h2>
                <span role="status" aria-live="polite">{filteredEvents.length} {filteredEvents.length === 1 ? "evento" : "eventos"}</span>
              </div>
              <div className="grid grid-cols-1 gap-7 sm:grid-cols-2 lg:grid-cols-3">
                {filteredEvents
                  .slice(
                    (Math.min(currentPage, Math.max(1, Math.ceil(filteredEvents.length / PAGE_SIZE))) - 1) * PAGE_SIZE,
                    Math.min(currentPage, Math.max(1, Math.ceil(filteredEvents.length / PAGE_SIZE))) * PAGE_SIZE,
                  )
                  .map((event) => (
                    <CatalogEventCard
                      key={event.idEvento}
                      event={event}
                      catalogReturnTo={catalogUrl}
                      onOpenDetails={saveCatalogScroll}
                    />
                  ))}
              </div>
              <Pagination
                currentPage={currentPage}
                totalItems={filteredEvents.length}
                pageSize={PAGE_SIZE}
                onPageChange={setCatalogPage}
                itemLabel="eventos"
              />
            </>
          )}
        </>
      )}
    </PageContainer>
  );
}
