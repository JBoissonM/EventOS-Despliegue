import { useRef, useState } from "react";
import { Maximize2, X } from "lucide-react";

export function TicketQrZoom({ imageUrl }: { imageUrl: string }) {
  const dialog = useRef<HTMLDialogElement>(null);
  const [failed, setFailed] = useState(false);
  return (
    <>
      <button type="button" className="eventos-qr-zoom" onClick={() => dialog.current?.showModal()}><Maximize2 size={17} aria-hidden="true" /> Ampliar código QR</button>
      <dialog ref={dialog} className="eventos-qr-dialog" aria-label="Código QR ampliado" onClick={(event) => { if (event.target === event.currentTarget) event.currentTarget.close(); }}>
        <div className="eventos-qr-dialog-body">
          <div><strong>Tu código de acceso</strong><button type="button" aria-label="Cerrar código QR" className="eventos-icon-button" onClick={() => dialog.current?.close()}><X size={23} /></button></div>
          {failed ? <p role="alert">No se pudo cargar el código QR.</p> : <img src={imageUrl} alt="Código QR ampliado del boleto" onError={() => setFailed(true)} />}
          <p>Presenta este código al personal de logística.</p>
        </div>
      </dialog>
    </>
  );
}
