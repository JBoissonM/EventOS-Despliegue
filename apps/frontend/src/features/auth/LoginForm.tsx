import { Info } from "lucide-react";
import { FieldMessage } from "../../components/atoms/FieldMessage/FieldMessage";
import { Input } from "../../components/atoms/Input/Input";
import { Button } from "../../components/atoms/Button/Button";
import { TextLink } from "../../components/atoms/TextLink/TextLink";
import { FormField } from "../../components/molecules/FormField";
import { PasswordField } from "../../components/molecules/PasswordField";
import { CaptchaField } from "../../components/molecules/CaptchaField";
import { AuthLayout } from "../../components/templates/AuthLayout";
import { Modal } from "../../components/molecules/Modal";
import { getAuthPathWithReturnUrl } from "../event-details/utils/eventReturnUrl";
import { useLoginForm } from "../auth/hooks/useLoginForm";
import { useLocation } from "react-router";

export function LoginForm() {
  const {
    formData,
    errors,
    loading,
    captchaError,
    modalBloqueoAbierto,
    recaptchaRef,
    returnPath,
    sesionCerradaPorOtroDispositivo,
    isCaptchaDisabled,
    handleChange,
    handleCaptchaChange,
    handleSubmit,
    cerrarModalBloqueo,
  } = useLoginForm();

  const location = useLocation();

  const cierreSesionNoConfirmado =
    location.state?.cierreSesionNoConfirmado === true;

  return (
    <AuthLayout title="Iniciar Sesión" generalError={errors.general}>
      {sesionCerradaPorOtroDispositivo && (
        <div
          role="alert"
          className="mb-4 rounded-md border border-amber-300 bg-amber-50 px-4 py-3 font-merriweather text-sm text-amber-950"
        >
          <p className="font-semibold text-amber-900">
            Tu sesión se cerró porque se abrió en otro dispositivo o navegador
          </p>
          <p className="mt-1.5 text-amber-900/90">
            Por política de seguridad de sesión única, al iniciar sesión en otra
            ubicación la sesión anterior se finaliza automáticamente. Inicia
            sesión nuevamente para continuar aquí.
          </p>
        </div>
      )}
      {cierreSesionNoConfirmado && (
        <div
          role="alert"
          className="mb-4 rounded-md border border-eventos-error bg-eventos-surface px-4 py-3 font-merriweather text-sm text-eventos-ink"
        >
          <p className="font-semibold text-eventos-error">
            No se pudo confirmar el cierre de sesión en el servidor
          </p>
          <p className="mt-2">
            Tu sesión se cerró en este navegador, pero hubo un problema de
            conexión y no pudimos confirmar que el servidor invalidara tu
            sesión.
          </p>
        </div>
      )}
      <form onSubmit={handleSubmit} className="space-y-4">
        
        <FormField label="Correo Electrónico" htmlFor="correo">
          <Input id="correo" type="email" name="correo" placeholder="Ingresar tu correo electrónico" aria-describedby="email-error" value={formData.correo} onChange={handleChange} hasError={!!errors.correo}/>
          <div className="min-h-1.5 mt-1">
            {errors.correo ? (
              <p className="mt-1 text-eventos-error text-xs font-merriweather">{errors.correo}</p>
            ) : (
              <FieldMessage variant="helper">
                Usa tu correo institucional (@ipn.mx, @alumno.ipn.mx) o tu cuenta personal. 
              </FieldMessage>
            )}
          </div>
        </FormField>

        <div className="-mt-8">
          <PasswordField id="contrasena" name="contrasena" label="Contraseña" placeholder="Ejemplo01!" value={formData.contrasena} onChange={handleChange} error={errors.contrasena}/>
        </div>    
        {!isCaptchaDisabled && (
          <CaptchaField recaptchaRef={recaptchaRef} onChange={handleCaptchaChange} error={captchaError}
            sitekey="6LddCvktAAAAAM980VTf7Y1lBBjUbjKEIOqMEXBi"
          />
        )}

        <Button fullWidth size="md" variant="primary" className="mt-2" type="submit" text="Iniciar Sesión" loadingText="Iniciando sesión..." loading={loading}/>

        <div className="mt-1 text-center">
          <TextLink to={("/recuperar-contrasena")} className="text-sky-500 hover:text-sky-600 font-merriweather font-semibold text-[16px]">
            ¿Olvidaste tu contraseña?
          </TextLink>
        </div>
        <div className="mt-1 text-center">
          <TextLink to={getAuthPathWithReturnUrl("/registro", returnPath)} className="text-sky-500 hover:text-sky-600 font-merriweather font-semibold text-[16px]">
            ¿No tienes cuenta? Regístrate
          </TextLink>
        </div>
        <div
          role="note"
          className="mt-2 flex items-start gap-2 rounded-md border border-gray-200 bg-gray-50 px-3 py-2.5 text-xs leading-relaxed text-gray-700 font-merriweather"
        >
          <Info size={16} className="mt-0.5 shrink-0 text-eventos-secondary" aria-hidden="true" />
          <p>
            <strong className="text-gray-900">Sesión única activa:</strong> Por seguridad, si inicias sesión con esta misma cuenta en otro dispositivo o navegador, tu sesión anterior se cerrará automáticamente.
          </p>
        </div>
      </form>

      <Modal titulo="Acceso bloqueado temporalmente" contenido="" mostrarModal={modalBloqueoAbierto} cerrarModal={cerrarModalBloqueo}>
        <div className="space-y-4 font-merriweather text-sm text-gray-700">
          <p>
            Has superado el límite de 5 intentos fallidos consecutivos de inicio de sesión.
          </p>
          <p>
            Por motivos de seguridad y protección contra accesos no autorizados, el ingreso a esta cuenta ha sido suspendido durante 30 minutos.
          </p>
          <div className="flex justify-end pt-2">
            <Button text="Cerrar" type="button" onClick={cerrarModalBloqueo} className="bg-[#5c1d33] hover:bg-[#4a1c2d] text-white px-6 py-2 rounded-md transition-colors shadow"/>
          </div>
        </div>
      </Modal>
    </AuthLayout>
  );
}

export default LoginForm;