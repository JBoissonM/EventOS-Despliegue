import { Injectable, Logger } from '@nestjs/common';
import * as nodemailer from 'nodemailer';
import { generarPDFBoleto } from '../../../common/utils/boleto-pdf.util';
import { ModalidadAcceso } from '@eventos/shared';
import { construirNombreArchivoBoleto } from '../../../common/utils/nombre-archivo-boleto.util';

export interface DatosCorreoBoleto {
  destinatario: string;
  nombreAsistente: string;
  idBoleto: number;
  idModalidadAcceso?: ModalidadAcceso;
  nombreEvento: string;
  nombreSubEvento: string;
  fecha: string;
  horaInicio: string;
  horaFin: string;
  nombreRecinto: string;
  asiento?: { fila: string; numero: number } | null;
  qrBase64?: string;
}

@Injectable()
export class MailService {
  private transporter: nodemailer.Transporter;
  private readonly logger = new Logger(MailService.name);

  constructor() {
    const port = Number(process.env.SMTP_PORT) || 465;
    this.transporter = nodemailer.createTransport({
      host: process.env.SMTP_HOST || 'smtp.gmail.com',
      port,
      secure: port === 465,
      auth: {
        user: process.env.SMTP_USER,
        pass: process.env.SMTP_PASS,
      },
    });
  }

  async enviarCorreoConfirmacionReserva(datos: DatosCorreoBoleto): Promise<void> {
    const attachments: nodemailer.SendMailOptions['attachments'] = [];
    const timestamp = new Date().getTime();
    const esRegistroSimple =
      datos.idModalidadAcceso === ModalidadAcceso.REGISTRO_SIMPLE;

    let seccionQrHtml = `
      <div style="margin-top: 20px; padding: 14px; background-color: #f8fafc; border: 1px solid #e2e8f0; border-radius: 8px; color: #334155; font-size: 14px; line-height: 1.5;">
        Tu inscripción nominal ha quedado confirmada en el padrón de inscritos. Esta actividad utiliza <strong>Registro simple sin QR</strong>, por lo que no necesitas presentar código QR ni boleto impreso en la entrada.
      </div>
    `;

    if (datos.qrBase64 && !esRegistroSimple) {
      const base64Data = datos.qrBase64.replace(/^data:image\/png;base64,/, '');
      const uniqueCid = `qr-${datos.idBoleto}-${timestamp}@eventos.escom`; 
      
      attachments.push({
        filename: `qr-acceso.png`,
        content: base64Data,
        encoding: 'base64',
        cid: uniqueCid,
        contentType: 'image/png',
        contentDisposition: 'inline'
      });

      seccionQrHtml = `
        <div style="text-align: center; margin: 24px 0;">
          <p style="margin-bottom: 8px; font-weight: bold; color: #1e293b;">Presenta este código QR en el acceso:</p>
          <img src="cid:${uniqueCid}" alt="Código QR del Boleto" style="width: 220px; height: 220px; border: 1px solid #e2e8f0; border-radius: 8px; padding: 8px;" />
        </div>
      `;

      try {
        const pdfBuffer = await generarPDFBoleto(datos);
        attachments.push({
          filename: construirNombreArchivoBoleto(datos.nombreSubEvento, datos.idBoleto),
          content: pdfBuffer,
          contentType: 'application/pdf',
        });
      } catch (error) {
        this.logger.error('Error al generar el PDF del boleto', error);
      }
    }

    const textoAsiento = datos.asiento
      ? `Fila ${datos.asiento.fila}, Asiento ${datos.asiento.numero}`
      : esRegistroSimple
        ? 'Registro nominal (Sin asiento asignado)'
        : 'Admisión general — Sin asiento asignado';

    const mensajeIntro = esRegistroSimple
      ? 'Tu lugar ha sido confirmado en la lista de inscritos de la actividad.'
      : 'Tu lugar ha sido reservado exitosamente. Hemos adjuntado a este correo tu boleto oficial en formato <strong>PDF</strong> para que puedas descargarlo.';

    const html = `
      <div style="font-family: Arial, sans-serif; max-width: 600px; margin: 0 auto; border: 1px solid #e2e8f0; border-radius: 12px; overflow: hidden;">
        <span style="display:none; color:transparent; font-size:1px;">Ref: ${timestamp}</span>
        
        <div style="background-color: #6b1d2f; color: #ffffff; padding: 20px; text-align: center;">
          <h2 style="margin: 0;">Confirmación de Reserva - EventOS</h2>
        </div>
        
        <div style="padding: 24px; color: #334155;">
          <p>Hola <strong>${this.escaparHtml(datos.nombreAsistente)}</strong>,</p>
          <p>${mensajeIntro}</p>
          
          <table style="width: 100%; border-collapse: collapse; margin-top: 16px; background-color: #f8fafc; border-radius: 8px; padding: 12px;">
            <tr><td style="padding: 8px 12px; font-weight: bold;">Folio:</td><td style="padding: 8px 12px;">#${datos.idBoleto}</td></tr>
            <tr><td style="padding: 8px 12px; font-weight: bold;">Evento:</td><td style="padding: 8px 12px;">${this.escaparHtml(datos.nombreEvento)}</td></tr>
            <tr><td style="padding: 8px 12px; font-weight: bold;">Actividad:</td><td style="padding: 8px 12px;">${this.escaparHtml(datos.nombreSubEvento)}</td></tr>
            <tr><td style="padding: 8px 12px; font-weight: bold;">Horario:</td><td style="padding: 8px 12px;">${this.escaparHtml(datos.fecha)} (${this.escaparHtml(datos.horaInicio)} - ${this.escaparHtml(datos.horaFin)})</td></tr>
            <tr><td style="padding: 8px 12px; font-weight: bold;">Recinto:</td><td style="padding: 8px 12px;">${this.escaparHtml(datos.nombreRecinto)}</td></tr>
            <tr><td style="padding: 8px 12px; font-weight: bold;">Lugar:</td><td style="padding: 8px 12px;">${textoAsiento}</td></tr>
          </table>

          ${seccionQrHtml}

          <p style="font-size: 12px; color: #64748b; margin-top: 24px; border-top: 1px solid #e2e8f0; padding-top: 12px;">
            ID Transacción: ${timestamp} <br>
            Si no puedes asistir, recuerda cancelar tu reservación desde la plataforma.
          </p>
        </div>
      </div>
    `;

    const randomSuffix = Math.floor(Math.random() * 10000).toString().padStart(4, '0');
    const subject = esRegistroSimple
      ? `Confirmación de registro: ${datos.nombreSubEvento} [Folio #${datos.idBoleto}-${randomSuffix}]`
      : `Tu boleto: ${datos.nombreSubEvento} [Folio #${datos.idBoleto}-${randomSuffix}]`;

    await this.transporter.sendMail({
      from: process.env.SMTP_FROM || process.env.SMTP_USER,
      to: datos.destinatario,
      subject,
      html,
      attachments,
    });

    this.logger.log(`Correo de confirmación enviado a ${datos.destinatario} (Boleto #${datos.idBoleto})`);
  }

  /** Escapa caracteres HTML especiales en texto ingresado por usuarios. */
  private escaparHtml(texto: string): string {
    return texto
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#39;');
  }

  private resolverEnlaceEvento(idEvento: number): string {
    const base = (process.env.FRONTEND_URL || 'http://localhost:5173').replace(
      /\/+$/,
      '',
    );
    return `${base}/eventos/${idEvento}`;
  }

  private construirHtmlCorreoInstitucional(
    encabezado: string,
    cuerpoHtml: string,
    pieHtml = 'EventOS — Escuela Superior de Cómputo (IPN).',
  ): string {
    return `
      <div style="font-family: Arial, sans-serif; max-width: 600px; margin: 0 auto; border: 1px solid #e2e8f0; border-radius: 12px; overflow: hidden;">
        <div style="background-color: #6b1d2f; color: #ffffff; padding: 20px; text-align: center;">
          <h2 style="margin: 0;">${this.escaparHtml(encabezado)}</h2>
        </div>
        <div style="padding: 24px; color: #334155; line-height: 1.6;">
          ${cuerpoHtml}
          <p style="font-size: 12px; color: #64748b; margin-top: 24px; border-top: 1px solid #e2e8f0; padding-top: 12px;">
            ${pieHtml}
          </p>
        </div>
      </div>
    `;
  }

  private async enviarCorreoSeguro(
    destinatario: string,
    asunto: string,
    html: string,
    contextoLog: string,
  ): Promise<void> {
    try {
      await this.transporter.sendMail({
        from: process.env.SMTP_FROM || process.env.SMTP_USER,
        to: destinatario,
        subject: asunto,
        html,
      });
      this.logger.log(`${contextoLog} enviado a ${destinatario}`);
    } catch (error) {
      this.logger.error(
        `Fallo al enviar ${contextoLog} a ${destinatario}`,
        error,
      );
    }
  }

  async enviarCorreoACambioRecintoConservado(datos: {
    destinatario: string;
    nombreAsistente: string;
    nombreEvento: string;
    nombreSubEvento?: string;
    nuevoRecinto: string;
    fecha: string;
    horaInicio: string;
    idModalidadDestino?: ModalidadAcceso;
    removioAsiento?: boolean;
  }): Promise<void> {
    const esRegistroSimple =
      datos.idModalidadDestino === ModalidadAcceso.REGISTRO_SIMPLE;
    const mensajeValidez = esRegistroSimple
      ? 'Tu inscripción nominal actual sigue siendo totalmente válida. No es necesario realizar ningún proceso de re-registro; tu asistencia se validará en la lista de inscritos al momento de ingresar sin código QR.'
      : 'Tu boleto actual sigue siendo totalmente válido. No es necesario realizar ningún proceso de re-registro ni generar un nuevo comprobante; puedes presentar el mismo código QR que recibiste previamente al momento de ingresar.';

    const cuerpo = `
      <p>Hola, <strong>${this.escaparHtml(datos.nombreAsistente)}</strong>:</p>
      <p>Te informamos que el evento <strong>${this.escaparHtml(datos.nombreEvento)}</strong>, programado para el día <strong>${this.escaparHtml(datos.fecha)}</strong>, ha cambiado de ubicación.</p>
      <table style="width: 100%; border-collapse: collapse; margin: 16px 0; background-color: #f8fafc; border-radius: 8px;">
        ${datos.nombreSubEvento ? `<tr><td style="padding: 8px 12px; font-weight: bold;">Actividad:</td><td style="padding: 8px 12px;">${this.escaparHtml(datos.nombreSubEvento)}</td></tr>` : ''}
        <tr><td style="padding: 8px 12px; font-weight: bold;">Nuevo Recinto:</td><td style="padding: 8px 12px;">${this.escaparHtml(datos.nuevoRecinto)}</td></tr>
        <tr><td style="padding: 8px 12px; font-weight: bold;">Horario:</td><td style="padding: 8px 12px;">${this.escaparHtml(datos.horaInicio)}</td></tr>
      </table>
      <p>${mensajeValidez}</p>
      ${
        datos.removioAsiento
          ? '<p style="background-color: #f8fafc; border: 1px solid #e2e8f0; border-radius: 8px; padding: 12px; font-size: 14px;">Debido a la nueva configuración del espacio, tu acceso pasa a admisión general sin butaca numerada asignada.</p>'
          : ''
      }
      <p>Si tienes dudas adicionales, puedes contactar al equipo organizador a través de este medio.</p>
      <p>Saludos cordiales,<br>Equipo de EventOS</p>
    `;

    const html = this.construirHtmlCorreoInstitucional(
      'Actualización de ubicación - EventOS',
      cuerpo,
    );
    await this.enviarCorreoSeguro(
      datos.destinatario,
      `Actualización de ubicación para ${datos.nombreEvento}`,
      html,
      'Correo A (cambio de recinto conservado)',
    );
  }

  async enviarCorreoBCambioModalidadNuevoRegistro(datos: {
    destinatario: string;
    nombreAsistente: string;
    nombreEvento: string;
    idEvento: number;
    nuevoRecinto: string;
  }): Promise<void> {
    const enlace = this.resolverEnlaceEvento(datos.idEvento);
    const cuerpo = `
      <p>Hola, <strong>${this.escaparHtml(datos.nombreAsistente)}</strong>:</p>
      <p>Te contactamos para informarte que el evento <strong>${this.escaparHtml(datos.nombreEvento)}</strong> ha tenido un cambio en el recinto de confirmación, lo cual modifica la distribución de asientos y la capacidad del lugar.</p>
      <p>Debido a los requerimientos del nuevo espacio (<strong>${this.escaparHtml(datos.nuevoRecinto)}</strong>), tu boleto anterior ha sido invalidado automáticamente en nuestro sistema.</p>
      <p>Para asegurar tu asistencia, es necesario que realices un nuevo registro para seleccionar tu espacio en la nueva configuración:</p>
      <p style="margin: 18px 0;">
        <strong>Enlace para nuevo registro:</strong><br>
        <a href="${this.escaparHtml(enlace)}" style="color: #6b1d2f; word-break: break-all;">${this.escaparHtml(enlace)}</a>
      </p>
      <p>Lamentamos los inconvenientes que este cambio pueda ocasionarle a tu logística y agradecemos tu comprensión.</p>
      <p>Atentamente,<br>Equipo de EventOS</p>
    `;

    const html = this.construirHtmlCorreoInstitucional(
      'Reasignación de accesos - EventOS',
      cuerpo,
    );
    await this.enviarCorreoSeguro(
      datos.destinatario,
      `IMPORTANTE: Cambio de sede y reasignación de accesos - ${datos.nombreEvento}`,
      html,
      'Correo B (cambio de modalidad requiere nuevo registro)',
    );
  }

  async enviarCorreoCCambioAccesoLibre(datos: {
    destinatario: string;
    nombreAsistente: string;
    nombreEvento: string;
    fecha: string;
    nuevoRecinto: string;
  }): Promise<void> {
    const cuerpo = `
      <p>Hola, <strong>${this.escaparHtml(datos.nombreAsistente)}</strong>:</p>
      <p>Queremos informarte que la modalidad de entrada para <strong>${this.escaparHtml(datos.nombreEvento)}</strong>, a celebrarse el próximo <strong>${this.escaparHtml(datos.fecha)}</strong>, ha sido modificada a Acceso Libre.</p>
      <p>El evento se llevará a cabo en <strong>${this.escaparHtml(datos.nuevoRecinto)}</strong>.</p>
      <p><strong>¿Qué significa esto para ti?</strong></p>
      <p>Tu boleto o registro previo ha sido cancelado por el sistema, ya que no se requerirá presentar código QR ni boleto impreso para ingresar. El acceso se registrará directamente en la entrada por orden de llegada hasta completar el aforo del recinto.</p>
      <p>Te recomendamos llegar con anticipación para asegurar tu lugar.</p>
      <p>Saludos cordiales,<br>Equipo de EventOS</p>
    `;

    const html = this.construirHtmlCorreoInstitucional(
      'Actualización a Acceso Libre - EventOS',
      cuerpo,
    );
    await this.enviarCorreoSeguro(
      datos.destinatario,
      `Actualización de acceso: Entrada libre para ${datos.nombreEvento}`,
      html,
      'Correo C (cambio a acceso libre)',
    );
  }

  async enviarCorreoDCancelacionSobrecupoFifo(datos: {
    destinatario: string;
    nombreAsistente: string;
    nombreEvento: string;
  }): Promise<void> {
    const cuerpo = `
      <p>Hola, <strong>${this.escaparHtml(datos.nombreAsistente)}</strong>:</p>
      <p>Queremos informarte que el evento <strong>${this.escaparHtml(datos.nombreEvento)}</strong> ha tenido que cambiar de sede a un recinto de menor capacidad. Para gestionar el acceso con justicia y transparencia, los lugares se han conservado respetando de manera estricta el orden cronológico de registro.</p>
      <p>Lamentamos profundamente comunicarte que, debido a esta reducción del aforo máximo, tu boleto ha tenido que ser cancelado ya que se superó el límite de lugares disponibles en la nueva ubicación.</p>
      <p>Ofrecemos una sincera disculpa en nombre de la organización por los inconvenientes y molestias que esta situación imprevista pueda ocasionar en tus planes.</p>
      <p>Atentamente,<br>Equipo de EventOS</p>
    `;

    const html = this.construirHtmlCorreoInstitucional(
      'Cancelación por reducción de aforo - EventOS',
      cuerpo,
    );
    await this.enviarCorreoSeguro(
      datos.destinatario,
      `Cancelación de boleto por reducción de aforo - ${datos.nombreEvento}`,
      html,
      'Correo D (cancelación sobrecupo FIFO)',
    );
  }

  async enviarNotificacionBoletoCanceladoPorRevocacion(datos: {
    destinatario: string;
    nombreAsistente: string;
    nombreEvento: string;
  }): Promise<void> {
    const cuerpo = `
      <p>Hola, <strong>${this.escaparHtml(datos.nombreAsistente || 'Usuario')}</strong>:</p>
      <p>Te informamos que tu invitación al evento privado <strong>${this.escaparHtml(datos.nombreEvento)}</strong> ha sido revocada por el organizador.</p>
      <p>Debido a este cambio, tu boleto previo ha quedado <strong>cancelado</strong> y ya no será válido para ingresar al evento, liberando tu lugar automáticamente.</p>
      <p>Puedes consultar el estado actualizado de tus reservaciones en la sección <strong>Mis Boletos</strong> dentro de EventOS.</p>
      <p>Atentamente,<br>Equipo de EventOS</p>
    `;

    const html = this.construirHtmlCorreoInstitucional(
      'Boleto Cancelado por Cambio en Lista de Invitados - EventOS',
      cuerpo,
    );
    await this.enviarCorreoSeguro(
      datos.destinatario,
      `Tu boleto fue cancelado: ${datos.nombreEvento} - EventOS`,
      html,
      'Aviso de boleto cancelado por revocación de invitación',
    );
  }

  async enviarNotificacionCambioRecinto(datos: {
    destinatario: string;
    nombreAsistente: string;
    nombreEvento: string;
    nombreSubEvento: string;
    nuevoRecinto: string;
    fecha: string;
    horaInicio: string;
    horaFin: string;
  }): Promise<void> {
    await this.enviarCorreoACambioRecintoConservado({
      destinatario: datos.destinatario,
      nombreAsistente: datos.nombreAsistente,
      nombreEvento: datos.nombreEvento,
      nombreSubEvento: datos.nombreSubEvento,
      nuevoRecinto: datos.nuevoRecinto,
      fecha: datos.fecha,
      horaInicio: datos.horaInicio,
      removioAsiento: true,
    });
  }

  async enviarInvitacionLogistica(datos: {
    destinatario: string;
    nombreEvento: string;
    organizador: string;
    enlaceActivacion: string;
  }): Promise<void> {
    const organizadorHtml = this.escaparHtml(datos.organizador);
    const nombreEventoHtml = this.escaparHtml(datos.nombreEvento);

    const html = `
      <div style="font-family: Arial, sans-serif; max-width: 600px; margin: 0 auto; border: 1px solid #e2e8f0; border-radius: 12px; overflow: hidden;">
        <div style="background-color: #6b1d2f; color: #ffffff; padding: 20px; text-align: center;">
          <h2 style="margin: 0;">Invitación a Personal de Logística - EventOS</h2>
        </div>
        
        <div style="padding: 24px; color: #334155;">
          <p>Hola,</p>
          <p>El organizador <strong>${organizadorHtml}</strong> te ha invitado a formar parte del <strong>Personal de Logística</strong> para el evento institucional:</p>
          
          <div style="margin: 20px 0; padding: 16px; background-color: #f8fafc; border: 1px solid #e2e8f0; border-radius: 8px; text-align: center;">
            <h3 style="margin: 0; color: #6b1d2f; font-size: 18px;">${nombreEventoHtml}</h3>
          </div>

          <p>Como colaborador de logística, podrás validar los accesos de los asistentes mediante escaneo de código QR durante la realización de las actividades.</p>
          <p>Para completar tu registro en EventOS con este correo electrónico y unirte automáticamente al equipo del evento, haz clic en el siguiente botón:</p>

          <div style="text-align: center; margin: 32px 0;">
            <a href="${datos.enlaceActivacion}" style="background-color: #6b1d2f; color: #ffffff; padding: 14px 28px; text-decoration: none; border-radius: 8px; font-weight: bold; font-size: 16px; display: inline-block;">
              Completar mi registro y unirme al equipo
            </a>
          </div>

          <p style="font-size: 13px; color: #dc2626; text-align: center;">
            * Este enlace es de un solo uso y expirará en <strong>48 horas naturales</strong>.
          </p>

          <p style="font-size: 12px; color: #64748b; margin-top: 24px; border-top: 1px solid #e2e8f0; padding-top: 12px;">
            Si no reconoces esta invitación, puedes ignorar este mensaje con seguridad.
          </p>
        </div>
      </div>
    `;

    try {
      await this.transporter.sendMail({
        from: process.env.SMTP_FROM || process.env.SMTP_USER,
        to: datos.destinatario,
        subject: `Invitación al Personal de Logística: ${datos.nombreEvento} - EventOS`,
        html,
      });
      this.logger.log(`Invitación de logística enviada a ${datos.destinatario}`);
    } catch (error) {
      this.logger.error(`Fallo al enviar invitación de logística a ${datos.destinatario}`, error);
      throw error;
    }
  }

  async enviarConfirmacionAsignacionLogistica(datos: {
    destinatario: string;
    nombreUsuario: string;
    nombreEvento: string;
  }): Promise<void> {
    const html = `
      <div style="font-family: Arial, sans-serif; max-width: 600px; margin: 0 auto; border: 1px solid #e2e8f0; border-radius: 12px; overflow: hidden;">
        <div style="background-color: #6b1d2f; color: #ffffff; padding: 20px; text-align: center;">
          <h2 style="margin: 0;">Asignación a Personal de Logística - EventOS</h2>
        </div>
        
        <div style="padding: 24px; color: #334155;">
          <p>Hola <strong>${datos.nombreUsuario}</strong>,</p>
          <p>Te confirmamos que has sido asignado como <strong>Personal de Logística</strong> para el evento:</p>
          
          <div style="margin: 20px 0; padding: 16px; background-color: #f8fafc; border: 1px solid #e2e8f0; border-radius: 8px; text-align: center;">
            <h3 style="margin: 0; color: #6b1d2f; font-size: 18px;">${datos.nombreEvento}</h3>
          </div>

          <p>Ya puedes consultar las actividades programadas en tu panel de eventos asignados y utilizar el escáner QR de acceso durante la fecha del evento.</p>

          <p style="font-size: 12px; color: #64748b; margin-top: 24px; border-top: 1px solid #e2e8f0; padding-top: 12px;">
            EventOS — Escuela Superior de Cómputo (IPN).
          </p>
        </div>
      </div>
    `;

    try {
      await this.transporter.sendMail({
        from: process.env.SMTP_FROM || process.env.SMTP_USER,
        to: datos.destinatario,
        subject: `Asignación a Personal de Logística: ${datos.nombreEvento} - EventOS`,
        html,
      });
      this.logger.log(`Confirmación de asignación enviada a ${datos.destinatario}`);
    } catch (error) {
      this.logger.error(`Fallo al enviar confirmación de asignación a ${datos.destinatario}`, error);
    }
  }

  async enviarNotificacionOrganizadorLogisticaAceptada(datos: {
    destinatario: string;
    nombreOrganizador: string;
    nombreColaborador: string;
    correoColaborador: string;
    nombreEvento: string;
  }): Promise<void> {
    const html = `
      <div style="font-family: Arial, sans-serif; max-width: 600px; margin: 0 auto; border: 1px solid #e2e8f0; border-radius: 12px; overflow: hidden;">
        <div style="background-color: #6b1d2f; color: #ffffff; padding: 20px; text-align: center;">
          <h2 style="margin: 0;">Nuevo Integrante de Logística - EventOS</h2>
        </div>
        
        <div style="padding: 24px; color: #334155;">
          <p>Hola <strong>${datos.nombreOrganizador}</strong>,</p>
          <p>Te informamos que un colaborador ha aceptado la invitación y activado su cuenta como <strong>Personal de Logística</strong> para tu evento:</p>
          
          <div style="margin: 20px 0; padding: 16px; background-color: #f8fafc; border: 1px solid #e2e8f0; border-radius: 8px;">
            <p style="margin: 0 0 8px 0;"><strong>Evento:</strong> ${datos.nombreEvento}</p>
            <p style="margin: 0 0 8px 0;"><strong>Colaborador:</strong> ${datos.nombreColaborador}</p>
            <p style="margin: 0;"><strong>Correo:</strong> ${datos.correoColaborador}</p>
          </div>

          <p>El colaborador ya cuenta con acceso para escanear boletos y validar entradas en las actividades programadas de tu evento.</p>

          <p style="font-size: 12px; color: #64748b; margin-top: 24px; border-top: 1px solid #e2e8f0; padding-top: 12px;">
            Puedes gestionar y consultar a tu equipo de logística en cualquier momento desde el panel de administración del evento.
          </p>
        </div>
      </div>
    `;

    try {
      await this.transporter.sendMail({
        from: process.env.SMTP_FROM || process.env.SMTP_USER,
        to: datos.destinatario,
        subject: `Nuevo integrante de logística confirmado: ${datos.nombreEvento} - EventOS`,
        html,
      });
      this.logger.log(`Notificación enviada al organizador ${datos.destinatario}`);
    } catch (error) {
      this.logger.error(`Fallo al enviar notificación al organizador ${datos.destinatario}`, error);
    }
  }

  async enviarInvitacionEventoPrivado(datos: {
    destinatario: string;
    nombreUsuario: string;
    nombreEvento: string;
    descripcionEvento: string;
    organizador: string;
    enlaceEvento: string;
    requiereRegistro?: boolean;
    enlaceRegistro?: string;
    nombreSubEvento?: string;
    fecha?: string;
    horaInicio?: string;
    horaFin?: string;
    nombreRecinto?: string;
    esAccesoLibre?: boolean;
  }): Promise<void> {
    const nombreUsuarioHtml = this.escaparHtml(datos.nombreUsuario);
    const organizadorHtml = this.escaparHtml(datos.organizador);
    const nombreEventoHtml = this.escaparHtml(datos.nombreEvento);
    const descripcionEventoHtml = this.escaparHtml(datos.descripcionEvento);
    const nombreSubEventoHtml = datos.nombreSubEvento
      ? this.escaparHtml(datos.nombreSubEvento)
      : '';
    const fechaHtml = datos.fecha ? this.escaparHtml(datos.fecha) : '';
    const horarioHtml =
      datos.horaInicio && datos.horaFin
        ? `${this.escaparHtml(datos.horaInicio.slice(0, 5))} - ${this.escaparHtml(datos.horaFin.slice(0, 5))}`
        : '';
    const recintoHtml = datos.nombreRecinto
      ? this.escaparHtml(datos.nombreRecinto)
      : '';

    const esAccesoLibre = Boolean(datos.esAccesoLibre);
    const requiereRegistro = Boolean(datos.requiereRegistro) && !esAccesoLibre;
    const enlaceDestino =
      requiereRegistro && datos.enlaceRegistro
        ? datos.enlaceRegistro
        : datos.enlaceEvento;
    const saludoHtml = nombreUsuarioHtml
      ? `Hola <strong>${nombreUsuarioHtml}</strong>,`
      : 'Hola,';
    const instruccionHtml = esAccesoLibre
      ? 'Esta actividad privada es de <strong>acceso libre</strong>, por lo que no requiere crear una cuenta ni reservar boleto previo. Puedes consultar la ficha informativa en el siguiente enlace:'
      : requiereRegistro
        ? 'Para visualizar esta actividad privada y tramitar tu boleto digital, completa tu registro en EventOS con este correo electrónico mediante el siguiente botón:'
        : 'Al estar registrado en la lista de invitados, esta actividad ahora se encuentra disponible para ti en EventOS para que puedas consultar sus detalles y reservar tu lugar.';
    const textoBoton = esAccesoLibre
      ? 'Ver detalles de la actividad'
      : requiereRegistro
        ? 'Completar mi registro y acceder al evento'
        : 'Ver detalles y reservar mi lugar';
    const notaPieHtml = esAccesoLibre
      ? 'Este correo es informativo con los datos de fecha, horario y recinto de la actividad.'
      : requiereRegistro
        ? 'Este enlace de registro es de un solo uso y expirará en <strong>48 horas naturales</strong>. Si no reconoces esta invitación, puedes ignorar este mensaje con seguridad.'
        : 'Inicia sesión con tu cuenta en EventOS para acceder a la cartelera y tramitar tu boleto digital.';

    const detallesSubeventoHtml =
      nombreSubEventoHtml || fechaHtml || horarioHtml || recintoHtml
        ? `
          <div style="margin-top: 12px; padding-top: 12px; border-top: 1px solid #e2e8f0; font-size: 13px; color: #334155;">
            ${nombreSubEventoHtml ? `<p style="margin: 4px 0;"><strong>Actividad:</strong> ${nombreSubEventoHtml}</p>` : ''}
            ${fechaHtml ? `<p style="margin: 4px 0;"><strong>Fecha:</strong> ${fechaHtml}</p>` : ''}
            ${horarioHtml ? `<p style="margin: 4px 0;"><strong>Horario:</strong> ${horarioHtml}</p>` : ''}
            ${recintoHtml ? `<p style="margin: 4px 0;"><strong>Recinto:</strong> ${recintoHtml}</p>` : ''}
          </div>
        `
        : '';

    const html = `
      <div style="font-family: Arial, sans-serif; max-width: 600px; margin: 0 auto; border: 1px solid #e2e8f0; border-radius: 12px; overflow: hidden;">
        <div style="background-color: #6b1d2f; color: #ffffff; padding: 20px; text-align: center;">
          <h2 style="margin: 0;">Invitación a Evento Privado - EventOS</h2>
        </div>
        
        <div style="padding: 24px; color: #334155;">
          <p>${saludoHtml}</p>
          <p>El organizador <strong>${organizadorHtml}</strong> te ha invitado a participar en la siguiente actividad privada institucional:</p>
          
          <div style="margin: 20px 0; padding: 16px; background-color: #f8fafc; border: 1px solid #e2e8f0; border-radius: 8px;">
            <h3 style="margin: 0 0 8px 0; color: #6b1d2f; font-size: 18px;">${nombreEventoHtml}</h3>
            <p style="margin: 0; color: #475569; font-size: 14px;">${descripcionEventoHtml}</p>
            ${detallesSubeventoHtml}
          </div>

          <p>${instruccionHtml}</p>

          <div style="text-align: center; margin: 32px 0;">
            <a href="${enlaceDestino}" style="background-color: #6b1d2f; color: #ffffff; padding: 14px 28px; text-decoration: none; border-radius: 8px; font-weight: bold; font-size: 16px; display: inline-block;">
              ${textoBoton}
            </a>
          </div>

          <p style="font-size: 12px; color: #64748b; margin-top: 24px; border-top: 1px solid #e2e8f0; padding-top: 12px;">
            ${notaPieHtml}
          </p>
        </div>
      </div>
    `;

    try {
      await this.transporter.sendMail({
        from: process.env.SMTP_FROM || process.env.SMTP_USER,
        to: datos.destinatario,
        subject: `Invitación al evento: ${datos.nombreEvento} - EventOS`,
        html,
      });
      this.logger.log(`Invitación a evento privado enviada a ${datos.destinatario}`);
    } catch (error) {
      this.logger.error(
        `Fallo al enviar invitación a evento privado a ${datos.destinatario}`,
        error,
      );
      throw error;
    }
  }

  async enviarCorreoRecuperacionContrasena(datos: {
    destinatario: string;
    nombreUsuario: string;
    enlaceRecuperacion: string;
  }): Promise<void> {
    const timestamp = new Date().getTime();
    const randomSuffix = Math.floor(Math.random() * 10000)
      .toString()
      .padStart(4, '0');

    const html = `
      <div style="font-family: Arial, sans-serif; max-width: 600px; margin: 0 auto; border: 1px solid #e2e8f0; border-radius: 12px; overflow: hidden;">
        <span style="display:none; color:transparent; font-size:1px;">Ref: ${timestamp}</span>
        <div style="background-color: #6b1d2f; color: #ffffff; padding: 20px; text-align: center;">
          <h2 style="margin: 0;">Recuperación de Contraseña - EventOS</h2>
        </div>
        
        <div style="padding: 24px; color: #334155;">
          <p>Hola <strong>${datos.nombreUsuario}</strong>,</p>
          <p>Hemos recibido una solicitud para restablecer la contraseña de tu cuenta en <strong>EventOS</strong>.</p>
          <p>Haz clic en el siguiente botón para crear una nueva contraseña:</p>

          <div style="text-align: center; margin: 32px 0;">
            <a href="${datos.enlaceRecuperacion}" style="background-color: #6b1d2f; color: #ffffff; padding: 14px 28px; text-decoration: none; border-radius: 8px; font-weight: bold; font-size: 16px; display: inline-block;">
              Restablecer mi contraseña
            </a>
          </div>

          <p style="font-size: 13px; color: #dc2626; text-align: center;">
            * Este enlace es de un solo uso y expirará en <strong>15 minutos</strong>.
          </p>

          <p style="font-size: 12px; color: #64748b; margin-top: 24px; border-top: 1px solid #e2e8f0; padding-top: 12px;">
            ID Solicitud: ${timestamp} <br>
            Si tú no solicitaste este cambio, puedes ignorar este correo con seguridad; tu contraseña actual no será modificada.
          </p>
        </div>
      </div>
    `;

    try {
      await this.transporter.sendMail({
        from: process.env.SMTP_FROM || process.env.SMTP_USER,
        to: datos.destinatario,
        subject: `Restablecer contraseña - EventOS [Ref #${randomSuffix}]`,
        html,
      });
      this.logger.log(
        `Correo de recuperación de contraseña enviado a ${datos.destinatario}`,
      );
    } catch (error) {
      this.logger.error(
        `Fallo al enviar correo de recuperación a ${datos.destinatario}`,
        error,
      );
      if (process.env.NODE_ENV !== 'production') {
        this.logger.warn(
          `[DEV/QA FALLBACK] Omitiendo error SMTP en entorno no productivo para ${datos.destinatario}`,
        );
        return;
      }
      throw error;
    }
  }

  async enviarCorreoConfirmacionRegistro(datos: {
    destinatario: string;
    nombreUsuario: string;
    tipoCuenta: string;
    enlaceConfirmacion: string;
  }): Promise<void> {
    const timestamp = new Date().getTime();
    const randomSuffix = Math.floor(Math.random() * 10000)
      .toString()
      .padStart(4, '0');

    const html = `
      <div style="font-family: Arial, sans-serif; max-width: 600px; margin: 0 auto; border: 1px solid #e2e8f0; border-radius: 12px; overflow: hidden;">
        <span style="display:none; color:transparent; font-size:1px;">Ref: ${timestamp}</span>
        <div style="background-color: #6b1d2f; color: #ffffff; padding: 20px; text-align: center;">
          <h2 style="margin: 0;">Confirma tu correo electrónico - EventOS</h2>
        </div>
        
        <div style="padding: 24px; color: #334155;">
          <p>Hola <strong>${datos.nombreUsuario}</strong>,</p>
          <p>Gracias por iniciar tu registro en <strong>EventOS</strong> con el perfil de <strong>${datos.tipoCuenta}</strong>.</p>
          <p>Para completar la creación de tu cuenta y poder iniciar sesión en el sistema, confirma tu correo electrónico haciendo clic en el siguiente botón:</p>

          <div style="text-align: center; margin: 32px 0;">
            <a href="${datos.enlaceConfirmacion}" style="background-color: #6b1d2f; color: #ffffff; padding: 14px 28px; text-decoration: none; border-radius: 8px; font-weight: bold; font-size: 16px; display: inline-block;">
              Verificar mi correo y activar cuenta
            </a>
          </div>

          <p style="font-size: 13px; color: #dc2626; text-align: center;">
            * Este enlace es de un solo uso y expirará en <strong>15 minutos</strong>.
          </p>

          <p style="font-size: 12px; color: #64748b; margin-top: 24px; border-top: 1px solid #e2e8f0; padding-top: 12px;">
            ID Solicitud: ${timestamp} <br>
            Si tú no solicitaste este registro, puedes ignorar este mensaje y la cuenta no será creada.
          </p>
        </div>
      </div>
    `;

    try {
      await this.transporter.sendMail({
        from: process.env.SMTP_FROM || process.env.SMTP_USER,
        to: datos.destinatario,
        subject: `Verifica tu correo para completar tu registro - EventOS [Ref #${randomSuffix}]`,
        html,
      });
      this.logger.log(
        `Correo de confirmación de registro enviado a ${datos.destinatario}`,
      );
    } catch (error) {
      this.logger.error(
        `Fallo al enviar correo de confirmación de registro a ${datos.destinatario}`,
        error,
      );
      if (process.env.NODE_ENV !== 'production') {
        this.logger.warn(
          `[DEV/QA FALLBACK] Omitiendo error SMTP en entorno no productivo para ${datos.destinatario}`,
        );
        return;
      }
      throw error;
    }
  }

  /** Envía aviso por cancelación de evento completo o subevento individual. */
  async enviarNotificacionCancelacionEvento(datos: {
    destinatario: string;
    nombreDestinatario: string;
    destinatarioRol: 'asistente' | 'organizador';
    nombreEvento: string;
    motivo: string;
    nombreSubEvento?: string;
  }): Promise<void> {
    const esSubevento = Boolean(datos.nombreSubEvento);
    const nombreDestinatario = this.escaparHtml(datos.nombreDestinatario || 'Usuario');
    const nombreEvento = this.escaparHtml(datos.nombreEvento);
    const nombreSubEvento = datos.nombreSubEvento
      ? this.escaparHtml(datos.nombreSubEvento)
      : '';
    const motivoHtml = this.escaparHtml(datos.motivo).replace(/\r?\n/g, '<br>');

    const titulo = esSubevento
      ? 'Actividad Cancelada - EventOS'
      : 'Evento Cancelado - EventOS';
    const subject = esSubevento
      ? `Actividad cancelada: ${datos.nombreSubEvento} - EventOS`
      : `Evento cancelado: ${datos.nombreEvento} - EventOS`;

    let mensajePrincipal = `Te informamos que el evento <strong>${nombreEvento}</strong> ha sido cancelado, por lo que los boletos asociados quedaron invalidados.`;
    if (datos.destinatarioRol === 'organizador') {
      mensajePrincipal = `Te informamos que la Subdirección de Servicios Educativos ha cancelado tu evento <strong>${nombreEvento}</strong>. Los espacios asignados fueron liberados y los boletos emitidos quedaron invalidados.`;
    } else if (esSubevento) {
      mensajePrincipal = `Te informamos que la actividad <strong>${nombreSubEvento}</strong> del evento <strong>${nombreEvento}</strong> ha sido cancelada, por lo que tu boleto correspondiente a esta actividad quedó invalidado.`;
    }

    const textoPie =
      datos.destinatarioRol === 'organizador'
        ? 'Puedes consultar el estado actualizado de tus eventos en la sección "Mis Eventos" dentro de EventOS.'
        : 'Puedes consultar el estado de tus reservaciones en la sección "Mis Boletos" dentro de EventOS.';

    const html = `
      <div style="font-family: Arial, sans-serif; max-width: 600px; margin: 0 auto; border: 1px solid #e2e8f0; border-radius: 12px; overflow: hidden;">
        <div style="background-color: #6b1d2f; color: #ffffff; padding: 20px; text-align: center;">
          <h2 style="margin: 0;">${titulo}</h2>
        </div>

        <div style="padding: 24px; color: #334155;">
          <p>Hola <strong>${nombreDestinatario}</strong>,</p>
          <p>${mensajePrincipal}</p>

          <div style="margin-top: 20px; padding: 12px 14px; background-color: #f8fafc; border: 1px solid #e2e8f0; border-radius: 8px; font-size: 14px; color: #334155; line-height: 1.5;">
            <strong>Motivo de cancelación:</strong><br>
            ${motivoHtml}
          </div>

          <p style="font-size: 12px; color: #64748b; margin-top: 24px; border-top: 1px solid #e2e8f0; padding-top: 12px;">
            ${textoPie}
          </p>
        </div>
      </div>
    `;

    try {
      await this.transporter.sendMail({
        from: process.env.SMTP_FROM || process.env.SMTP_USER,
        to: datos.destinatario,
        subject,
        html,
      });
      this.logger.log(
        `Aviso de cancelación (${datos.destinatarioRol}) enviado a ${datos.destinatario}`,
      );
    } catch (error) {
      this.logger.error(
        `Fallo al enviar aviso de cancelación a ${datos.destinatario}`,
        error,
      );
    }
  }

  /** Envía aviso al organizador o a los asistentes cuando un evento se cancela por inhabilitación de su recinto. */
  async enviarNotificacionCancelacionPorRecintoInhabilitado(datos: {
    destinatario: string;
    nombreDestinatario: string;
    destinatarioRol: 'asistente' | 'organizador';
    nombreEvento: string;
    nombreRecinto: string;
    motivo: string;
  }): Promise<void> {
    const nombreDestinatario = this.escaparHtml(datos.nombreDestinatario || 'Usuario');
    const nombreEvento = this.escaparHtml(datos.nombreEvento);
    const nombreRecinto = this.escaparHtml(datos.nombreRecinto);
    const motivoHtml = this.escaparHtml(datos.motivo).replace(/\r?\n/g, '<br>');

    const esOrganizador = datos.destinatarioRol === 'organizador';
    const titulo = esOrganizador
      ? 'Tu Evento fue Cancelado por Recinto Inhabilitado - EventOS'
      : 'Evento Cancelado por Espacio Inhabilitado - EventOS';
    const subject = esOrganizador
      ? `Tu evento fue cancelado por recinto inhabilitado: ${datos.nombreEvento} - EventOS`
      : `Evento cancelado por espacio inhabilitado: ${datos.nombreEvento} - EventOS`;

    const mensajePrincipal = esOrganizador
      ? `Te informamos que tu evento <strong>${nombreEvento}</strong> fue cancelado automáticamente porque el recinto asignado (<strong>${nombreRecinto}</strong>) ha sido inhabilitado. Los boletos emitidos fueron cancelados y los asistentes registrados ya fueron notificados por correo electrónico.`
      : `Te informamos que el evento <strong>${nombreEvento}</strong> fue cancelado porque el espacio asignado (<strong>${nombreRecinto}</strong>) ha sido inhabilitado. Tu boleto asociado a este evento quedó cancelado automáticamente.`;

    const bloqueReprogramacion = esOrganizador
      ? `
          <div style="margin-top: 16px; padding: 12px 14px; background-color: #fffbeb; border: 1px solid #fde68a; border-radius: 8px; font-size: 14px; color: #78350f; line-height: 1.5;">
            <strong>¿Deseas reprogramar tu evento?</strong><br>
            Puedes volver a solicitar tu evento eligiendo otro espacio, fecha y horario disponibles desde la sección <strong>"Solicitar evento"</strong> en EventOS.
          </div>`
      : '';

    const textoPie = esOrganizador
      ? 'Puedes consultar el estado actualizado de tus eventos en la sección "Mis Eventos" dentro de EventOS.'
      : 'Puedes consultar el estado de tus reservaciones en la sección "Mis Boletos" o explorar otros eventos disponibles en la cartelera de EventOS.';

    const html = `
      <div style="font-family: Arial, sans-serif; max-width: 600px; margin: 0 auto; border: 1px solid #e2e8f0; border-radius: 12px; overflow: hidden;">
        <div style="background-color: #6b1d2f; color: #ffffff; padding: 20px; text-align: center;">
          <h2 style="margin: 0;">${titulo}</h2>
        </div>

        <div style="padding: 24px; color: #334155;">
          <p>Hola <strong>${nombreDestinatario}</strong>,</p>
          <p>${mensajePrincipal}</p>

          <div style="margin-top: 20px; padding: 12px 14px; background-color: #f8fafc; border: 1px solid #e2e8f0; border-radius: 8px; font-size: 14px; color: #334155; line-height: 1.5;">
            <strong>Motivo de cancelación:</strong><br>
            ${motivoHtml}
          </div>
          ${bloqueReprogramacion}

          <p style="font-size: 12px; color: #64748b; margin-top: 24px; border-top: 1px solid #e2e8f0; padding-top: 12px;">
            ${textoPie}
          </p>
        </div>
      </div>
    `;

    try {
      await this.transporter.sendMail({
        from: process.env.SMTP_FROM || process.env.SMTP_USER,
        to: datos.destinatario,
        subject,
        html,
      });
      this.logger.log(
        `Aviso de cancelación por recinto inhabilitado (${datos.destinatarioRol}) enviado a ${datos.destinatario}`,
      );
    } catch (error) {
      this.logger.error(
        `Fallo al enviar aviso de cancelación por recinto inhabilitado a ${datos.destinatario}`,
        error,
      );
    }
  }

  /** Avisa al organizador cuando se deshabilita un equipo en el laboratorio asignado a su evento activo. */
  async enviarNotificacionEquipoDeshabilitadoOrganizador(datos: {
    destinatario: string;
    nombreDestinatario: string;
    nombreEvento: string;
    nombreSubEvento: string;
    nombreRecinto: string;
    numeroEquipo: number;
    aforoActual: number;
    cupoEfectivo: number;
    boletosCancelados: number;
  }): Promise<void> {
    const nombreDestinatario = this.escaparHtml(datos.nombreDestinatario || 'Organizador');
    const nombreEvento = this.escaparHtml(datos.nombreEvento);
    const nombreSubEvento = this.escaparHtml(datos.nombreSubEvento);
    const nombreRecinto = this.escaparHtml(datos.nombreRecinto);

    const detalleBoletos =
      datos.boletosCancelados > 0
        ? `Debido a que tu evento ya se encontraba al límite de cupo, se cancelaron automáticamente <strong>${datos.boletosCancelados}</strong> boleto(s) correspondiente(s) a los últimos asistentes registrados, quienes ya fueron notificados por correo electrónico.`
        : 'Tus asistentes registrados actuales no se vieron afectados.';

    const html = `
      <div style="font-family: Arial, sans-serif; max-width: 600px; margin: 0 auto; border: 1px solid #e2e8f0; border-radius: 12px; overflow: hidden;">
        <div style="background-color: #6b1d2f; color: #ffffff; padding: 20px; text-align: center;">
          <h2 style="margin: 0;">Aviso de Equipo Deshabilitado - EventOS</h2>
        </div>

        <div style="padding: 24px; color: #334155;">
          <p>Hola <strong>${nombreDestinatario}</strong>,</p>
          <p>Te informamos que el equipo <strong>#${datos.numeroEquipo}</strong> del recinto <strong>${nombreRecinto}</strong>, asignado a tu evento <strong>${nombreEvento}</strong> (${nombreSubEvento}), ha sido deshabilitado por la administración.</p>

          <div style="margin-top: 16px; padding: 12px 14px; background-color: #f8fafc; border: 1px solid #e2e8f0; border-radius: 8px; font-size: 14px; color: #334155; line-height: 1.6;">
            <strong>Aforo disponible actual del laboratorio:</strong> ${datos.aforoActual} equipo(s)<br>
            <strong>Cupo efectivo vigente de tu actividad:</strong> ${datos.cupoEfectivo} lugar(es)<br>
            <strong>Impacto en boletos:</strong> ${detalleBoletos}
          </div>

          <p style="font-size: 12px; color: #64748b; margin-top: 24px; border-top: 1px solid #e2e8f0; padding-top: 12px;">
            Puedes revisar el estado actualizado de tu evento en la sección "Mis Eventos" dentro de EventOS.
          </p>
        </div>
      </div>
    `;

    try {
      await this.transporter.sendMail({
        from: process.env.SMTP_FROM || process.env.SMTP_USER,
        to: datos.destinatario,
        subject: `Equipo deshabilitado en ${datos.nombreRecinto} (${datos.nombreEvento}) - EventOS`,
        html,
      });
      this.logger.log(
        `Aviso de equipo deshabilitado enviado al organizador ${datos.destinatario}`,
      );
    } catch (error) {
      this.logger.error(
        `Fallo al enviar aviso de equipo deshabilitado al organizador ${datos.destinatario}`,
        error,
      );
    }
  }

  /** Avisa al último asistente cuyo boleto se canceló por reducción de cupo tras falla de equipo en laboratorio. */
  async enviarNotificacionBoletoCanceladoPorFallaEquipo(datos: {
    destinatario: string;
    nombreDestinatario: string;
    nombreEvento: string;
    nombreSubEvento: string;
    nombreRecinto: string;
  }): Promise<void> {
    const nombreDestinatario = this.escaparHtml(datos.nombreDestinatario || 'Usuario');
    const nombreEvento = this.escaparHtml(datos.nombreEvento);
    const nombreSubEvento = this.escaparHtml(datos.nombreSubEvento);
    const nombreRecinto = this.escaparHtml(datos.nombreRecinto);

    const html = `
      <div style="font-family: Arial, sans-serif; max-width: 600px; margin: 0 auto; border: 1px solid #e2e8f0; border-radius: 12px; overflow: hidden;">
        <div style="background-color: #6b1d2f; color: #ffffff; padding: 20px; text-align: center;">
          <h2 style="margin: 0;">Boleto Cancelado por Ajuste de Cupo - EventOS</h2>
        </div>

        <div style="padding: 24px; color: #334155;">
          <p>Hola <strong>${nombreDestinatario}</strong>,</p>
          <p>Lamentamos informarte que debido a una falla en un equipo de cómputo en <strong>${nombreRecinto}</strong>, el cupo disponible para el evento <strong>${nombreEvento}</strong> (${nombreSubEvento}) se vio afectado y ya no cuenta con espacio disponible para tu reservación.</p>

          <div style="margin-top: 16px; padding: 12px 14px; background-color: #f8fafc; border: 1px solid #e2e8f0; border-radius: 8px; font-size: 14px; color: #334155; line-height: 1.5;">
            <strong>Motivo:</strong> Reducción de aforo por falla de equipo en el laboratorio asignado. Tu boleto quedó cancelado automáticamente siguiendo el orden de registro.
          </div>

          <p style="font-size: 12px; color: #64748b; margin-top: 24px; border-top: 1px solid #e2e8f0; padding-top: 12px;">
            Puedes consultar el estado de tus reservaciones en "Mis Boletos" o explorar otros eventos disponibles en EventOS.
          </p>
        </div>
      </div>
    `;

    try {
      await this.transporter.sendMail({
        from: process.env.SMTP_FROM || process.env.SMTP_USER,
        to: datos.destinatario,
        subject: `Tu boleto fue cancelado por falla en equipo: ${datos.nombreEvento} - EventOS`,
        html,
      });
      this.logger.log(
        `Aviso de boleto cancelado por falla de equipo enviado a ${datos.destinatario}`,
      );
    } catch (error) {
      this.logger.error(
        `Fallo al enviar aviso de boleto cancelado por falla de equipo a ${datos.destinatario}`,
        error,
      );
    }
  }

  /** Envía notificación formal al usuario cuando su cuenta es deshabilitada o reactivada por la administración. */
  async enviarNotificacionCambioEstatusCuenta(datos: {
    destinatario: string;
    nombreDestinatario: string;
    habilitada: boolean;
  }): Promise<void> {
    const nombre = this.escaparHtml(datos.nombreDestinatario || 'Usuario');
    const correo = this.escaparHtml(datos.destinatario);

    const subject = datos.habilitada
      ? 'Notificación de reactivación de cuenta - EventOS'
      : 'Notificación de deshabilitación de cuenta - EventOS';

    const titulo = datos.habilitada
      ? 'Cuenta Reactivada - EventOS'
      : 'Cuenta Deshabilitada - EventOS';

    const mensajePrincipal = datos.habilitada
      ? `Le informamos que su cuenta asociada al correo <strong>${correo}</strong> en la plataforma <strong>EventOS</strong> ha sido <strong>reactivada</strong> por la administración del sistema. A partir de este momento puede iniciar sesión y utilizar los servicios de la plataforma con normalidad.`
      : `Le informamos que su cuenta asociada al correo <strong>${correo}</strong> en la plataforma <strong>EventOS</strong> ha sido <strong>deshabilitada</strong> por la administración del sistema. Por motivos de seguridad, cualquier sesión activa ha sido finalizada y el acceso a la plataforma permanece suspendido.`;

    const bloqueContacto = datos.habilitada
      ? `<div style="margin-top: 16px; padding: 12px 14px; background-color: #f0fdf4; border: 1px solid #bbf7d0; border-radius: 8px; font-size: 14px; color: #166534; line-height: 1.5;">
            Su acceso ha quedado restablecido. Le recomendamos verificar que sus datos y vigencia de cuenta se encuentren actualizados al ingresar.
          </div>`
      : `<div style="margin-top: 16px; padding: 12px 14px; background-color: #f8fafc; border: 1px solid #e2e8f0; border-radius: 8px; font-size: 14px; color: #334155; line-height: 1.5;">
            Si considera que se trata de un error o requiere aclaración sobre el estado de su cuenta, le solicitamos comunicarse con la <strong>Administración de EventOS</strong> o con la <strong>Subdirección de Servicios Educativos de la ESCOM</strong>.
          </div>`;

    const html = `
      <div style="font-family: Arial, sans-serif; max-width: 600px; margin: 0 auto; border: 1px solid #e2e8f0; border-radius: 12px; overflow: hidden;">
        <div style="background-color: #6b1d2f; color: #ffffff; padding: 20px; text-align: center;">
          <h2 style="margin: 0;">${titulo}</h2>
        </div>

        <div style="padding: 24px; color: #334155; line-height: 1.6;">
          <p>Estimado(a) <strong>${nombre}</strong>,</p>
          <p>${mensajePrincipal}</p>
          ${bloqueContacto}
          <p style="font-size: 12px; color: #64748b; margin-top: 24px; border-top: 1px solid #e2e8f0; padding-top: 12px;">
            Atentamente,<br>
            <strong>Administración de EventOS · ESCOM - IPN</strong><br>
            Este es un correo informativo generado automáticamente; por favor no responda a este mensaje.
          </p>
        </div>
      </div>
    `;

    try {
      await this.transporter.sendMail({
        from: process.env.SMTP_FROM || process.env.SMTP_USER,
        to: datos.destinatario,
        subject,
        html,
      });
      this.logger.log(
        `Notificación de cambio de estatus (${datos.habilitada ? 'habilitada' : 'deshabilitada'}) enviada a ${datos.destinatario}`,
      );
    } catch (error) {
      this.logger.error(
        `Fallo al enviar notificación de cambio de estatus de cuenta a ${datos.destinatario}`,
        error,
      );
    }
  }

  async enviarCorreoVerificacionAprobada(datos: {
    destinatario: string;
    nombreUsuario: string;
    perfilVerificado: string;
  }): Promise<void> {
    const timestamp = new Date().getTime();
    const randomSuffix = Math.floor(Math.random() * 10000)
      .toString()
      .padStart(4, '0');

    const html = `
      <div style="font-family: Arial, sans-serif; max-width: 600px; margin: 0 auto; border: 1px solid #e2e8f0; border-radius: 12px; overflow: hidden;">
        <span style="display:none; color:transparent; font-size:1px;">Ref: ${timestamp}</span>
        <div style="background-color: #6b1d2f; color: #ffffff; padding: 20px; text-align: center;">
          <h2 style="margin: 0;">Verificación de Cuenta Aprobada - EventOS</h2>
        </div>
        
        <div style="padding: 24px; color: #334155;">
          <p>Hola <strong>${datos.nombreUsuario}</strong>,</p>
          <p>Te informamos que Subdirección ha revisado tu documentación probatoria y tu solicitud de verificación de identidad ha sido <strong>aprobada</strong>.</p>
          
          <div style="margin: 20px 0; padding: 16px; background-color: #f8fafc; border: 1px solid #e2e8f0; border-radius: 8px;">
            <p style="margin: 0 0 8px 0;"><strong>Estado de la cuenta:</strong> Verificado</p>
            <p style="margin: 0 0 8px 0;"><strong>Perfil validado:</strong> ${datos.perfilVerificado}</p>
            <p style="margin: 0;"><strong>Vigencia:</strong> 3 meses (90 días naturales)</p>
          </div>

          <p>Ya puedes ingresar a tu cuenta en EventOS y hacer uso de todas las funciones correspondientes a tu perfil verificado.</p>

          <p style="font-size: 12px; color: #64748b; margin-top: 24px; border-top: 1px solid #e2e8f0; padding-top: 12px;">
            ID Solicitud: ${timestamp} <br>
            EventOS — Escuela Superior de Cómputo (IPN).
          </p>
        </div>
      </div>
    `;

    try {
      await this.transporter.sendMail({
        from: process.env.SMTP_FROM || process.env.SMTP_USER,
        to: datos.destinatario,
        subject: `Tu solicitud de verificación de cuenta ha sido aprobada - EventOS [Ref #${randomSuffix}]`,
        html,
      });
      this.logger.log(
        `Correo de verificación aprobada enviado a ${datos.destinatario}`,
      );
    } catch (error) {
      this.logger.error(
        `Fallo al enviar correo de verificación aprobada a ${datos.destinatario}`,
        error,
      );
    }
  }

  async enviarCorreoVerificacionRechazada(datos: {
    destinatario: string;
    nombreUsuario: string;
    perfilSolicitado: string;
    motivoRechazo: string;
  }): Promise<void> {
    const timestamp = new Date().getTime();
    const randomSuffix = Math.floor(Math.random() * 10000)
      .toString()
      .padStart(4, '0');

    const html = `
      <div style="font-family: Arial, sans-serif; max-width: 600px; margin: 0 auto; border: 1px solid #e2e8f0; border-radius: 12px; overflow: hidden;">
        <span style="display:none; color:transparent; font-size:1px;">Ref: ${timestamp}</span>
        <div style="background-color: #6b1d2f; color: #ffffff; padding: 20px; text-align: center;">
          <h2 style="margin: 0;">Resultado de Solicitud de Verificación - EventOS</h2>
        </div>
        
        <div style="padding: 24px; color: #334155;">
          <p>Hola <strong>${datos.nombreUsuario}</strong>,</p>
          <p>Te informamos que Subdirección ha revisado tu solicitud de verificación para el perfil de <strong>${datos.perfilSolicitado}</strong> y en esta ocasión ha sido <strong>rechazada</strong>.</p>
          
          <div style="margin: 20px 0; padding: 16px; background-color: #fef2f2; border-left: 4px solid #dc2626; border-radius: 4px; color: #991b1b;">
            <p style="margin: 0 0 6px 0; font-weight: bold;">Motivo del rechazo:</p>
            <p style="margin: 0;">${datos.motivoRechazo}</p>
          </div>

          <p>Puedes ingresar nuevamente a la sección de <strong>Mi Perfil</strong> en EventOS para enviar una nueva solicitud adjuntando tu documento probatorio corregido en formato PDF.</p>

          <p style="font-size: 12px; color: #64748b; margin-top: 24px; border-top: 1px solid #e2e8f0; padding-top: 12px;">
            ID Solicitud: ${timestamp} <br>
            EventOS — Escuela Superior de Cómputo (IPN).
          </p>
        </div>
      </div>
    `;

    try {
      await this.transporter.sendMail({
        from: process.env.SMTP_FROM || process.env.SMTP_USER,
        to: datos.destinatario,
        subject: `Actualización sobre tu solicitud de verificación de cuenta - EventOS [Ref #${randomSuffix}]`,
        html,
      });
      this.logger.log(
        `Correo de verificación rechazada enviado a ${datos.destinatario}`,
      );
    } catch (error) {
      this.logger.error(
        `Fallo al enviar correo de verificación rechazada a ${datos.destinatario}`,
        error,
      );
    }
  }

  /** Envía aviso al organizador cuando una solicitud nueva o de modificación vence sin dictamen. */
  async enviarNotificacionSolicitudVencida(datos: {
    destinatario: string;
    nombreDestinatario: string;
    nombreEvento: string;
    tipo: 'nueva' | 'modificacion';
    motivo: string;
  }): Promise<void> {
    const nombreDestinatario = this.escaparHtml(
      datos.nombreDestinatario || 'Organizador',
    );
    const nombreEvento = this.escaparHtml(datos.nombreEvento);
    const motivoHtml = this.escaparHtml(datos.motivo).replace(/\r?\n/g, '<br>');

    const esModificacion = datos.tipo === 'modificacion';
    const encabezado = esModificacion
      ? 'Solicitud de Modificación Vencida - EventOS'
      : 'Solicitud de Evento Vencida - EventOS';
    const asunto = esModificacion
      ? `Solicitud de modificación vencida: ${datos.nombreEvento} - EventOS`
      : `Solicitud de evento vencida: ${datos.nombreEvento} - EventOS`;

    const mensajePrincipal = esModificacion
      ? `Te informamos que tu solicitud de modificación logística para el evento <strong>${nombreEvento}</strong> venció sin recibir dictamen de Subdirección antes de la fecha propuesta, por lo que fue rechazada automáticamente. Tu evento aprobado continúa vigente con su programación y recinto originales.`
      : `Te informamos que tu solicitud para el evento <strong>${nombreEvento}</strong> no recibió dictamen de Subdirección antes de la fecha programada, por lo que fue rechazada automáticamente y los espacios solicitados fueron liberados. Si deseas realizar el evento, puedes registrar una nueva solicitud con fechas futuras.`;

    const cuerpoHtml = `
      <p>Hola <strong>${nombreDestinatario}</strong>,</p>
      <p>${mensajePrincipal}</p>

      <div style="margin-top: 20px; padding: 12px 14px; background-color: #fef2f2; border-left: 4px solid #dc2626; border-radius: 4px; font-size: 14px; color: #991b1b; line-height: 1.5;">
        <strong>Motivo del rechazo automático:</strong><br>
        ${motivoHtml}
      </div>
    `;

    const html = this.construirHtmlCorreoInstitucional(
      encabezado,
      cuerpoHtml,
      'Puedes consultar el estado actualizado de tus solicitudes en la sección "Mis Eventos" dentro de EventOS.',
    );

    await this.enviarCorreoSeguro(
      datos.destinatario,
      asunto,
      html,
      `aviso de solicitud vencida (${datos.tipo})`,
    );
  }

  /** Envía al organizador el dictamen (aprobación o rechazo) de su solicitud de evento o modificación. */
  async enviarNotificacionDictamenSolicitud(datos: {
    destinatario: string;
    nombreDestinatario: string;
    idEvento: number;
    nombreEvento: string;
    dictamen: 'aprobada' | 'rechazada';
    tipo: 'nueva' | 'modificacion';
    motivoRechazo?: string | null;
  }): Promise<void> {
    const nombreDestinatario = this.escaparHtml(
      datos.nombreDestinatario || 'Organizador',
    );
    const nombreEvento = this.escaparHtml(datos.nombreEvento);
    const esAprobada = datos.dictamen === 'aprobada';
    const esModificacion = datos.tipo === 'modificacion';

    const encabezado = esAprobada
      ? esModificacion
        ? 'Modificación de Evento Aprobada - EventOS'
        : 'Solicitud de Evento Aprobada - EventOS'
      : esModificacion
        ? 'Modificación de Evento Rechazada - EventOS'
        : 'Solicitud de Evento Rechazada - EventOS';

    const asunto = esAprobada
      ? esModificacion
        ? `Modificación aprobada: ${datos.nombreEvento} - EventOS`
        : `Solicitud aprobada: ${datos.nombreEvento} - EventOS`
      : esModificacion
        ? `Modificación rechazada: ${datos.nombreEvento} - EventOS`
        : `Solicitud rechazada: ${datos.nombreEvento} - EventOS`;

    const mensajePrincipal = esAprobada
      ? esModificacion
        ? `Te informamos que Subdirección de Servicios Educativos ha <strong>aprobado</strong> tu solicitud de modificación logística para el evento <strong>${nombreEvento}</strong>. Los cambios ya fueron aplicados y se encuentran vigentes en la plataforma.`
        : `Te informamos que Subdirección de Servicios Educativos ha <strong>aprobado</strong> tu solicitud para el evento <strong>${nombreEvento}</strong>. Tu evento ya se encuentra autorizado y publicado en la plataforma.`
      : esModificacion
        ? `Te informamos que Subdirección de Servicios Educativos ha <strong>rechazado</strong> tu solicitud de modificación logística para el evento <strong>${nombreEvento}</strong>. Tu evento conserva intacta su programación y configuración original vigente.`
        : `Te informamos que Subdirección de Servicios Educativos ha <strong>rechazado</strong> tu solicitud para el evento <strong>${nombreEvento}</strong>, por lo que los espacios solicitados fueron liberados.`;

    const motivoLimpio = datos.motivoRechazo?.trim();
    const bloqueMotivoHtml =
      !esAprobada && motivoLimpio
        ? `
          <div style="margin-top: 20px; padding: 12px 14px; background-color: #fef2f2; border-left: 4px solid #dc2626; border-radius: 4px; font-size: 14px; color: #991b1b; line-height: 1.5;">
            <strong>Motivo del rechazo:</strong><br>
            ${this.escaparHtml(motivoLimpio).replace(/\r?\n/g, '<br>')}
          </div>
        `
        : '';

    const baseFrontend = (
      process.env.FRONTEND_URL || 'http://localhost:5173'
    ).replace(/\/+$/, '');
    const enlaceMisEventos = `${baseFrontend}/organizador/mis-eventos`;

    const cuerpoHtml = `
      <p>Hola <strong>${nombreDestinatario}</strong>,</p>
      <p>${mensajePrincipal}</p>
      ${bloqueMotivoHtml}
      <div style="text-align: center; margin: 28px 0 8px 0;">
        <a href="${enlaceMisEventos}" style="background-color: #6b1d2f; color: #ffffff; padding: 12px 24px; text-decoration: none; border-radius: 8px; font-weight: bold; font-size: 14px; display: inline-block;">
          Ir a Mis Eventos
        </a>
      </div>
    `;

    const html = this.construirHtmlCorreoInstitucional(
      encabezado,
      cuerpoHtml,
      'Puedes consultar el estado actualizado de tus eventos en la sección "Mis Eventos" dentro de EventOS.',
    );

    await this.enviarCorreoSeguro(
      datos.destinatario,
      asunto,
      html,
      `notificación de dictamen (${datos.dictamen}, ${datos.tipo}, evento #${datos.idEvento})`,
    );
  }
}