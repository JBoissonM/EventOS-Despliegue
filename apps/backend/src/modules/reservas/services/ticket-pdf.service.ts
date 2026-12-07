import { ConflictException, Injectable, NotFoundException } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { esModalidadConQr, EstadoBoleto } from '@eventos/shared';
import { generarPDFBoleto } from '../../../common/utils/boleto-pdf.util';
import { Repository } from 'typeorm';
import { UsuarioEntity } from '../../auth/entities/usuario.entity';
import { ReservationsService } from './reservations.service';
import { construirNombreArchivoBoleto } from '../../../common/utils/nombre-archivo-boleto.util';

export interface BoletoPdfGenerado {
  contenido: Uint8Array;
  nombreArchivo: string;
}

@Injectable()
export class TicketPdfService {
  constructor(
    private readonly reservationsService: ReservationsService,
    @InjectRepository(UsuarioEntity)
    private readonly usuarioRepo: Repository<UsuarioEntity>,
  ) {}

  async generar(idUsuario: number, idBoleto: number): Promise<BoletoPdfGenerado> {
    const detalle = await this.reservationsService.obtenerDetalleBoleto(idUsuario, idBoleto);
    if (!esModalidadConQr(detalle.subEvento.idModalidadAcceso)) {
      throw new ConflictException('Esta modalidad no genera boleto digital con código QR.');
    }
    if (detalle.estadoBoleto !== EstadoBoleto.VALIDO) {
      throw new ConflictException('Solo se pueden descargar boletos activos.');
    }

    const prefix = 'data:image/png;base64,';
    if (typeof detalle.qr !== 'string' || !detalle.qr.startsWith(prefix)) {
      throw new ConflictException('El boleto no tiene un código QR disponible.');
    }

    const usuario = await this.usuarioRepo.findOne({ where: { idUsuario } });
    if (!usuario) throw new NotFoundException('Usuario no encontrado.');
    const nombre = [usuario.nombre, usuario.apellidoPa, usuario.apellidoMa].filter(Boolean).join(' ');
    const contenido = await generarPDFBoleto({
      nombreAsistente: nombre,
      idBoleto,
      nombreEvento: detalle.evento.nombre,
      nombreSubEvento: detalle.subEvento.nombre,
      fecha: String(detalle.subEvento.fecha),
      horaInicio: detalle.subEvento.horaInicio,
      horaFin: detalle.subEvento.horaFin,
      nombreRecinto: detalle.recinto.nombre,
      asiento: detalle.asiento,
      qrBase64: detalle.qr,
    });
    return {
      contenido,
      nombreArchivo: construirNombreArchivoBoleto(detalle.subEvento.nombre, idBoleto),
    };
  }
}
