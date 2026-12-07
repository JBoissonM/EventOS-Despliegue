import { useEffect, useRef, useState } from "react";
import { useParams, useNavigate } from "react-router";
import { API_BASE_URL } from "../../lib/apiClient";
import { Button } from "../../components/atoms/Button/Button";
import { PageState } from "../../components/organisms/PageState/PageState";
import { Html5Qrcode, Html5QrcodeScannerState } from "html5-qrcode";

const VENTANA_MISMO_QR_MS = 2500;

interface AsistenteInfo {
  nombre: string;
  ocupacion: string;
}

export function EscanearBoleto() {
  const { idSubEvento } = useParams<{ idSubEvento: string }>();
  const navigate = useNavigate();

  const [aforoActual, setAforoActual] = useState<number>(0);
  const [aforoMaximo, setAforoMaximo] = useState<number>(50);
  const [errorCamara, setErrorCamara] = useState<string | null>(null);
  
  const [isReady, setIsReady] = useState<boolean>(false);
  const [guideSize, setGuideSize] = useState<number | null>(null);
  const [cameraStarted, setCameraStarted] = useState(false);
  const [requiereEscaneoQR, setRequiereEscaneoQR] = useState<boolean | null>(null);
  const [etiquetaModalidad, setEtiquetaModalidad] = useState<string>("");
  const [errorCarga, setErrorCarga] = useState<string | null>(null);

  const [estadoEscaneo, setEstadoEscaneo] = useState<"valido" | "denegado" | null>(null);
  const [datosAsistente, setDatosAsistente] = useState<AsistenteInfo | null>(null);
  const [mensajeError, setMensajeError] = useState<string>("");

  const scannerRef = useRef<Html5Qrcode | null>(null);
  const procesandoEscaneoRef = useRef<boolean>(false);
  const ultimoTokenProcesadoRef = useRef<string | null>(null);
  const tokenIgnoradoRef = useRef<{ token: string; hasta: number } | null>(null);

  const getToken = () => {
    const usuario = JSON.parse(localStorage.getItem("usuario") || "{}");
    return usuario.token || localStorage.getItem("token") || "";
  };

  useEffect(() => {
    procesandoEscaneoRef.current = false;
    setEstadoEscaneo(null);
    setDatosAsistente(null);
    setMensajeError("");

    if (!idSubEvento) return;
    fetch(`${API_BASE_URL}/logistica/subeventos/${idSubEvento}/control-acceso`, {
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${getToken()}`,
      },
    })
      .then(async (res) => {
        const data = await res.json();
        if (!res.ok) {
          throw new Error(data.message || "No se pudo consultar la modalidad de acceso.");
        }
        setAforoActual(data.totalIngresados ?? data.aforoActual ?? 0);
        setAforoMaximo(data.aforoMaximo ?? 50);
        setEtiquetaModalidad(data.etiquetaModalidad ?? "");
        setRequiereEscaneoQR(data.requiereEscaneoQR !== false);
      })
      .catch((err) => {
        console.error(err);
        setErrorCarga(err instanceof Error ? err.message : "Error al verificar la actividad.");
      });
  }, [idSubEvento]);

  useEffect(() => {
    if (requiereEscaneoQR !== true) return;
    const timer = setTimeout(() => {
      setIsReady(true);
    }, 100);
    return () => clearTimeout(timer);
  }, [requiereEscaneoQR]);

  const handleEscanearQr = async (qrValue: string) => {
    const tokenLimpio = qrValue.trim();
    if (!tokenLimpio || procesandoEscaneoRef.current) return;

    // Ignorar lecturas repetidas mientras el mismo QR siga frente a la cámara
    if (
      tokenIgnoradoRef.current &&
      tokenIgnoradoRef.current.token === tokenLimpio &&
      Date.now() < tokenIgnoradoRef.current.hasta
    ) {
      tokenIgnoradoRef.current.hasta = Date.now() + VENTANA_MISMO_QR_MS;
      return;
    }

    procesandoEscaneoRef.current = true;

    if (scannerRef.current?.getState() === Html5QrcodeScannerState.SCANNING) {
      try {
        scannerRef.current.pause(true);
      } catch (err) {
        console.error("Error al pausar el escáner:", err);
      }
    }

    try {
      ultimoTokenProcesadoRef.current = null;
      const response = await fetch(`${API_BASE_URL}/logistica/subeventos/${idSubEvento}/escanear`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${getToken()}`,
        },
        body: JSON.stringify({ tokenQr: tokenLimpio }),
      });

      const resData = await response.json();
      ultimoTokenProcesadoRef.current = tokenLimpio;

      if (!response.ok) {
        setEstadoEscaneo("denegado");
        setMensajeError(resData.message || "Boleto duplicado / Ya utilizado");
      } else {
        setEstadoEscaneo("valido");
        
        const asistente = resData.asistenteRecienIngresado;
        setDatosAsistente({
          nombre: asistente?.nombre || "Asistente",
          ocupacion: asistente?.ocupacion || "Participante",
        });

        if (resData.controlAcceso?.aforoActual !== undefined) {
          setAforoActual(resData.controlAcceso.aforoActual);
        } else {
          setAforoActual((prev) => prev + 1);
        }
      }
    } catch (err) {
      setEstadoEscaneo("denegado");
      setMensajeError("Error de conexión al validar el boleto.");
    }
  };

  const handleEscanearQrRef = useRef(handleEscanearQr);
  handleEscanearQrRef.current = handleEscanearQr;

  const reanudarEscaneo = () => {
    setEstadoEscaneo(null);
    setDatosAsistente(null);
    setMensajeError("");

    // Si hubo respuesta del servidor, bloquear temporalmente el mismo QR al reanudar
    if (ultimoTokenProcesadoRef.current) {
      tokenIgnoradoRef.current = {
        token: ultimoTokenProcesadoRef.current,
        hasta: Date.now() + VENTANA_MISMO_QR_MS,
      };
    } else {
      tokenIgnoradoRef.current = null;
    }

    procesandoEscaneoRef.current = false;

    if (scannerRef.current?.getState() === Html5QrcodeScannerState.PAUSED) {
      try {
        scannerRef.current.resume();
      } catch (err) {
        console.error("Error al reanudar el escáner:", err);
      }
    }
  };

  useEffect(() => {
    if (!isReady || requiereEscaneoQR !== true) return;

    setGuideSize(null);
    setCameraStarted(false);
    setErrorCamara(null);

    const scannerId = "reader-qr";
    const html5QrCode = new Html5Qrcode(scannerId);
    scannerRef.current = html5QrCode;
    let isCancelled = false;

    const detenerInstancia = () => {
      const state = html5QrCode.getState();
      if (
        state === Html5QrcodeScannerState.SCANNING ||
        state === Html5QrcodeScannerState.PAUSED
      ) {
        html5QrCode
          .stop()
          .catch((err) => console.error("Error al detener el escáner:", err));
      }
    };

    html5QrCode
      .start(
        { facingMode: "environment" },
        {
          fps: 10,
          qrbox: (viewfinderWidth, viewfinderHeight) => {
            const minEdge = Math.min(viewfinderWidth, viewfinderHeight);

            const minSize = 200;
            const maxSize = 280;

            let boxSize = Math.floor(minEdge * 0.7);

            if (minEdge < 260) {
              boxSize = Math.floor(minEdge * 0.8);
            } else {
              boxSize = Math.min(Math.max(boxSize, minSize), maxSize);
            }

            boxSize = Math.max(50, Math.min(boxSize, minEdge - 24));

            if (!isCancelled) setGuideSize(boxSize);

            return {
              width: boxSize,
              height: boxSize,
            };
          },
        },
        (decodedText) => {
          void handleEscanearQrRef.current(decodedText);
        },
        () => {}
      )
      .then(() => {
        if (isCancelled) {
          detenerInstancia();
        } else {
          setCameraStarted(true);
        }
      })
      .catch((err) => {
        if (!isCancelled) {
          console.error("Error al iniciar la cámara:", err);
          setErrorCamara("No se pudo iniciar la cámara. Verifica los permisos del navegador.");
        }
      });

    return () => {
      isCancelled = true;
      if (scannerRef.current === html5QrCode) {
        scannerRef.current = null;
      }
      detenerInstancia();
    };
  }, [idSubEvento, isReady, requiereEscaneoQR]);

  if (errorCarga) {
    return (
      <main className="mx-auto flex min-h-screen max-w-2xl items-center justify-center p-6 font-merriweather">
        <PageState
          variant="error"
          title="Escáner no disponible"
          description={errorCarga}
          action={<Button text="Volver" variant="primary" onClick={() => navigate(-1)} />}
        />
      </main>
    );
  }

  if (requiereEscaneoQR === false) {
    return (
      <main className="mx-auto flex min-h-screen max-w-2xl items-center justify-center p-6 font-merriweather">
        <PageState
          variant="error"
          title="Escáner deshabilitado"
          description={`Esta actividad tiene modalidad ${etiquetaModalidad || "sin boleto QR"} y no admite validación mediante código QR.`}
          action={<Button text="Volver" variant="primary" onClick={() => navigate(-1)} />}
        />
      </main>
    );
  }

  return (
    <div className="fixed inset-0 w-screen h-screen bg-black font-merriweather text-white flex flex-col justify-between overflow-hidden">
      
      <div className="absolute inset-0 w-full h-full z-0 overflow-hidden bg-black flex items-center justify-center">
        {isReady && (
          <div className="relative w-full max-w-lg">
            <div id="reader-qr" className="w-full overflow-hidden" />
            {cameraStarted && guideSize !== null && !errorCamara && !estadoEscaneo && (
              <div
                aria-hidden="true"
                className="pointer-events-none absolute left-1/2 top-1/2 z-10 -translate-x-1/2 -translate-y-1/2 rounded-lg border-2 border-white shadow-[0_0_0_1px_rgba(0,0,0,0.8)]"
                style={{ width: guideSize, height: guideSize }}
              />
            )}
          </div>
        )}
      </div>

      <main className="relative z-10 flex-1 flex flex-col items-center justify-between px-4 py-8 max-w-md mx-auto w-full text-center pointer-events-none">
        
        <div className="space-y-0.5 pointer-events-auto">
          <div className="text-3xl font-extrabold tracking-tight drop-shadow-md">
            {aforoActual}/{aforoMaximo}
          </div>
          <p className="text-xs uppercase tracking-wider text-gray-200 font-semibold drop-shadow">Aforo Actual</p>
        </div>

        {errorCamara && (
          <div className="p-3 bg-red-900/90 text-red-200 text-xs rounded-lg pointer-events-auto">
            {errorCamara}
          </div>
        )}

        <div className="w-full flex flex-col items-center space-y-4 pointer-events-auto">
          <p className="text-xs italic text-gray-200 drop-shadow bg-black/50 px-4 py-1.5 rounded-full">
            Coloca el código QR del boleto dentro del recuadro. Mantén la cámara estable.
          </p>

          <div className="w-full max-w-xs">
            <Button text="Cancelar" variant="primary" onClick={() => navigate(-1)} className="w-full py-3 font-semibold rounded-lg shadow-lg transition-colors font-merriweather"/>
          </div>
        </div>
      </main>

      {estadoEscaneo === "valido" && (
        <div className="fixed inset-0 bg-black/80 flex items-center justify-center p-4 z-50 backdrop-blur-sm">
          <div className="bg-white text-gray-900 rounded-2xl p-8 max-w-xs sm:max-w-sm w-full text-center shadow-2xl space-y-6 font-merriweather">
            <h2 className="text-2xl font-bold text-green-700">Acceso Válido</h2>
            <div className="space-y-1 text-sm sm:text-base">
              <p><strong>Nombre:</strong> {datosAsistente?.nombre}</p>
              <p><strong>Perfil:</strong> {datosAsistente?.ocupacion}</p>
            </div>
            <Button text="Escanear Siguiente" variant="primary" onClick={reanudarEscaneo} className="w-full py-3 bg-green-700 hover:bg-green-800 text-white font-semibold rounded-lg shadow transition-colors font-merriweather"/>
          </div>
        </div>
      )}

      {estadoEscaneo === "denegado" && (
        <div className="fixed inset-0 bg-black/80 flex items-center justify-center p-4 z-50 backdrop-blur-sm">
          <div className="bg-white text-gray-900 rounded-2xl p-8 max-w-xs sm:max-w-sm w-full text-center shadow-2xl space-y-6 font-merriweather">
            <h2 className="text-2xl font-bold text-red-700">Acceso Denegado</h2>
            <p className="text-sm font-semibold text-gray-800">{mensajeError}</p>
            <Button text="Reintentar" variant="primary" onClick={reanudarEscaneo} className="w-full py-3 font-semibold rounded-lg shadow transition-colors font-merriweather"/>
          </div>
        </div>
      )}
    </div>
  );
}

export default EscanearBoleto;