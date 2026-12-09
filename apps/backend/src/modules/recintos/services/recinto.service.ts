import {
    BadRequestException,
    ConflictException,
    Injectable,
    NotFoundException,
    Optional,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository, DataSource, EntityManager } from 'typeorm';
import { RecintoEntity } from '../entities/recinto.entity';
import { SubEventoEntity } from '../../eventos/entities/subevento.entity';
import { EventoEntity } from '../../eventos/entities/evento.entity';
import { BitacoraEventoEntity } from '../../eventos/entities/bitacoraEvento.entity';
import { EstadoEquipoEntity } from '../entities/estadoEquipo.entity';
import { MailService } from '../../reservas/services/mail.service';
import {
  calcularCapacidadEfectiva,
  esLaboratorioRecinto,
  EstadoBoleto,
  EstadoEvento,
  EstadoRecinto,
  EstadoSubEvento,
  ModalidadAcceso,
  ordenarRecintosLogicamente,
  validarCupoMaximo,
  validarModalidadEnRecinto,
} from '@eventos/shared';

interface EventoCanceladoNotificacion {
  idEvento: number;
  nombreEvento: string;
  organizador: {
    correo: string;
    nombreCompleto: string;
  } | null;
  asistentes: Array<{
    idUsuario: number;
    correo: string;
    nombreCompleto: string;
  }>;
}

interface SubeventoAfectadoPorEquipo {
  idEvento: number;
  idSubEvento: number;
  nombreEvento: string;
  nombreSubEvento: string;
  cupoEfectivo: number;
  organizador: {
    correo: string;
    nombreCompleto: string;
  } | null;
  asistentesCancelados: Array<{
    idUsuario: number;
    correo: string;
    nombreCompleto: string;
  }>;
}

@Injectable()
export class RecintoService {
    constructor(
        @InjectRepository(RecintoEntity)
        private readonly recintoRepository: Repository<RecintoEntity>,
        @InjectRepository(SubEventoEntity)
        private readonly subEventoRepository: Repository<SubEventoEntity>,
        @InjectRepository(EstadoEquipoEntity)
        private readonly estadoEquipoRepository: Repository<EstadoEquipoEntity>,
        private readonly dataSource: DataSource,
        @Optional()
        private readonly mailService?: MailService,
    ) {}

    private esLaboratorio(idRecinto: number): boolean {
        return esLaboratorioRecinto(idRecinto);
    }

    // Calcula el aforo del laboratorio a través de la tabla de equipos disponibles (estadoEquipo con estado = true)
    private async obtenerAforoReal(recinto: RecintoEntity): Promise<number> {
        if (!this.esLaboratorio(recinto.idRecinto)) {
            return recinto.aforo;
        }

        const equiposDisponibles = await this.estadoEquipoRepository.count({
            where: { idRecinto: recinto.idRecinto, estado: true },
        });

        if (recinto.aforo !== equiposDisponibles) {
            recinto.aforo = equiposDisponibles;
            await this.recintoRepository.update(recinto.idRecinto, {
                aforo: equiposDisponibles,
            });
        }

        return equiposDisponibles;
    }

    // Listamos todos los espacios con el aforo de laboratorios calculado desde estadoEquipo
    async listarTodosLosEspacios() {
        const recintos = await this.recintoRepository.find({
            order: { idRecinto: 'ASC' },
        });

        for (const recinto of recintos) {
            recinto.aforo = await this.obtenerAforoReal(recinto);
        }

        return ordenarRecintosLogicamente(recintos);
    }

    // Listamos únicamente espacios habilitados con su aforo actualizado
    async listarEspaciosDisponibles() {
        const recintos = await this.recintoRepository.find({
            where: { idEstadoRecinto: EstadoRecinto.HABILITADO },
            order: { idRecinto: 'ASC' },
        });

        for (const recinto of recintos) {
            recinto.aforo = await this.obtenerAforoReal(recinto);
        }

        return ordenarRecintosLogicamente(recintos);
    }

    private async cancelarEventosActivosPorRecinto(
        manager: EntityManager,
        recinto: RecintoEntity,
        idUsuarioActor?: number,
    ): Promise<EventoCanceladoNotificacion[]> {
        const eventosAfectados: Array<{
            idEvento: number;
            nombre: string;
            idOrganizador: number;
        }> = await manager.query(
            `SELECT DISTINCT e."idEvento", e."nombre", e."idOrganizador"
             FROM "evento" e
             INNER JOIN "subEvento" se ON se."idEvento" = e."idEvento"
             WHERE se."idRecinto" = $1
               AND e."idEstadoEvento" IN ($2, $3)
               AND se."estado" IN ($4, $5)`,
            [
                recinto.idRecinto,
                EstadoEvento.ACEPTADO,
                EstadoEvento.ENPROCESO,
                EstadoSubEvento.ACEPTADO,
                EstadoSubEvento.ENPROCESO,
            ],
        );

        const cancelados: EventoCanceladoNotificacion[] = [];

        for (const ev of eventosAfectados) {
            const asistentesRows: Array<{
                idUsuario: number;
                correo: string;
                nombre: string;
                apellidoPa: string;
            }> = await manager.query(
                `SELECT DISTINCT u."idUsuario", u."correo", u."nombre", u."apellidoPa"
                 FROM "asistenteEvento" ae
                 INNER JOIN "subEvento" se ON ae."idSubEvento" = se."idSubEvento"
                 INNER JOIN "boleto" b ON ae."idBoleto" = b."idBoleto"
                 INNER JOIN "usuario" u ON ae."idUsuario" = u."idUsuario"
                 WHERE se."idEvento" = $1
                   AND b."idEstadoBoleto" = $2`,
                [ev.idEvento, EstadoBoleto.VALIDO],
            );

            const organizadorRows: Array<{
                correo: string;
                nombre: string;
                apellidoPa: string;
            }> = await manager.query(
                `SELECT u."correo", u."nombre", u."apellidoPa"
                 FROM "usuario" u
                 WHERE u."idUsuario" = $1
                 LIMIT 1`,
                [ev.idOrganizador],
            );

            await manager.query(
                `DELETE FROM "retencionAsiento"
                 WHERE "idSubEvento" IN (
                   SELECT "idSubEvento" FROM "subEvento" WHERE "idEvento" = $1
                 )`,
                [ev.idEvento],
            );

            await manager.update(
                EventoEntity,
                { idEvento: ev.idEvento },
                { idEstadoEvento: EstadoEvento.CANCELADO },
            );

            await manager.update(
                SubEventoEntity,
                { idEvento: ev.idEvento },
                { estado: EstadoSubEvento.CANCELADO },
            );

            await manager.query(
                `UPDATE "boleto"
                 SET "idEstadoBoleto" = $1
                 WHERE "idBoleto" IN (
                   SELECT ae."idBoleto"
                   FROM "asistenteEvento" ae
                   INNER JOIN "subEvento" se ON ae."idSubEvento" = se."idSubEvento"
                   WHERE se."idEvento" = $2 AND ae."idBoleto" IS NOT NULL
                 )`,
                [EstadoBoleto.CANCELADO, ev.idEvento],
            );

            const subeventos = await manager.findBy(SubEventoEntity, {
                idEvento: ev.idEvento,
            });
            for (const sub of subeventos) {
                await manager.save(BitacoraEventoEntity, {
                    idEvento: ev.idEvento,
                    idSubEvento: sub.idSubEvento,
                    idUsuarioActor: idUsuarioActor ?? ev.idOrganizador,
                    idEstadoEvento: EstadoEvento.CANCELADO,
                });
            }

            const org = organizadorRows[0];
            cancelados.push({
                idEvento: ev.idEvento,
                nombreEvento: ev.nombre,
                organizador: org
                    ? {
                        correo: org.correo,
                        nombreCompleto: [org.nombre, org.apellidoPa]
                            .filter(Boolean)
                            .join(' ')
                            .trim(),
                    }
                    : null,
                asistentes: asistentesRows.map((a) => ({
                    idUsuario: a.idUsuario,
                    correo: a.correo,
                    nombreCompleto: [a.nombre, a.apellidoPa]
                        .filter(Boolean)
                        .join(' ')
                        .trim(),
                })),
            });
        }

        return cancelados;
    }

    private async notificarCancelacionesPorRecinto(
        nombreRecinto: string,
        motivo: string,
        eventosCancelados: EventoCanceladoNotificacion[],
    ): Promise<void> {
        if (!this.mailService || eventosCancelados.length === 0) return;

        const envios: Promise<void>[] = [];

        for (const evento of eventosCancelados) {
            if (evento.organizador?.correo) {
                envios.push(
                    this.mailService.enviarNotificacionCancelacionPorRecintoInhabilitado({
                        destinatario: evento.organizador.correo,
                        nombreDestinatario: evento.organizador.nombreCompleto || 'Organizador',
                        destinatarioRol: 'organizador',
                        nombreEvento: evento.nombreEvento,
                        nombreRecinto,
                        motivo,
                    }),
                );
            }

            for (const asistente of evento.asistentes) {
                if (!asistente.correo) continue;
                envios.push(
                    this.mailService.enviarNotificacionCancelacionPorRecintoInhabilitado({
                        destinatario: asistente.correo,
                        nombreDestinatario: asistente.nombreCompleto || 'Usuario',
                        destinatarioRol: 'asistente',
                        nombreEvento: evento.nombreEvento,
                        nombreRecinto,
                        motivo,
                    }),
                );
            }
        }

        await Promise.allSettled(envios);
    }

    // Cambiamos el estado del espacio
    async cambiarEstadoEspacio(
        idRecinto: number,
        idEstadoRecinto: EstadoRecinto,
        idUsuarioActor?: number,
    ) {
        const recintoActual = await this.recintoRepository.findOneBy({ idRecinto });
        if (!recintoActual) {
            throw new NotFoundException(`Recinto con ID ${idRecinto} no encontrado.`);
        }

        const aforoActual = await this.obtenerAforoReal(recintoActual);

        if (idEstadoRecinto === EstadoRecinto.HABILITADO) {
            if (this.esLaboratorio(idRecinto) && aforoActual <= 0) {
                throw new ConflictException(
                    'No se puede habilitar un laboratorio sin equipos funcionales (RN-38).',
                );
            }
        }

        let eventosCancelados: EventoCanceladoNotificacion[] = [];

        const recinto = await this.dataSource.transaction(async (manager) => {
            recintoActual.idEstadoRecinto = idEstadoRecinto;
            const saved = await manager.save(RecintoEntity, recintoActual);

            if (idEstadoRecinto !== EstadoRecinto.HABILITADO) {
                eventosCancelados = await this.cancelarEventosActivosPorRecinto(
                    manager,
                    saved,
                    idUsuarioActor,
                );
            }

            return saved;
        });

        if (eventosCancelados.length > 0) {
            const estadoTexto =
                idEstadoRecinto === EstadoRecinto.MANTENIMIENTO
                    ? 'puesto en mantenimiento'
                    : 'inhabilitado';
            const motivo = `El recinto "${recinto.nombre}" asignado al evento fue ${estadoTexto} por la administración.`;
            void this.notificarCancelacionesPorRecinto(
                recinto.nombre,
                motivo,
                eventosCancelados,
            );
        }

        return {
            mensaje: 'Operación realizada con éxito. Recinto actualizado.',
            recinto,
            eventosCancelados: eventosCancelados.length,
        };
    }

    // Consultamos los equipos del laboratorio
    async listarEquiposPorLaboratorio(idRecinto: number) {
        const recinto = await this.recintoRepository.findOneBy({ idRecinto });
        if (!recinto) {
            throw new NotFoundException('Recinto no encontrado.');
        }

        if (!this.esLaboratorio(idRecinto)) {
            throw new BadRequestException('El recinto no es un laboratorio.');
        }

        return await this.estadoEquipoRepository.find({
            where: { idRecinto },
            order: { numeroEquipo: 'ASC' },
        });
    }

    private async ajustarSubeventosPorEquipoDeshabilitado(
        manager: EntityManager,
        recinto: RecintoEntity,
        equiposHabilitados: number,
    ): Promise<SubeventoAfectadoPorEquipo[]> {
        const subeventosActivos: Array<{
            idSubEvento: number;
            idEvento: number;
            nombreSubEvento: string;
            nombreEvento: string;
            cupoMaximo: number | null;
            idModalidadAcceso: number | null;
            organizadorCorreo: string | null;
            organizadorNombre: string | null;
            organizadorApellidoPa: string | null;
        }> = await manager.query(
            `SELECT
                se."idSubEvento",
                se."idEvento",
                se."nombre" AS "nombreSubEvento",
                e."nombre" AS "nombreEvento",
                se."cupoMaximo",
                se."idModalidadAcceso",
                u."correo" AS "organizadorCorreo",
                u."nombre" AS "organizadorNombre",
                u."apellidoPa" AS "organizadorApellidoPa"
             FROM "subEvento" se
             INNER JOIN "evento" e ON se."idEvento" = e."idEvento"
             LEFT JOIN "usuario" u ON e."idOrganizador" = u."idUsuario"
             WHERE se."idRecinto" = $1
               AND e."idEstadoEvento" IN ($2, $3)
               AND se."estado" IN ($4, $5)`,
            [
                recinto.idRecinto,
                EstadoEvento.ACEPTADO,
                EstadoEvento.ENPROCESO,
                EstadoSubEvento.ACEPTADO,
                EstadoSubEvento.ENPROCESO,
            ],
        );

        const afectados: SubeventoAfectadoPorEquipo[] = [];

        for (const sub of subeventosActivos) {
            const cupoMaximoActual =
                sub.cupoMaximo !== null && sub.cupoMaximo !== undefined
                    ? Number(sub.cupoMaximo)
                    : null;

            if (cupoMaximoActual !== null && cupoMaximoActual > equiposHabilitados) {
                await manager.update(
                    SubEventoEntity,
                    { idSubEvento: sub.idSubEvento },
                    { cupoMaximo: equiposHabilitados },
                );
            }

            const cupoEfectivo = calcularCapacidadEfectiva(
                cupoMaximoActual,
                equiposHabilitados,
                sub.idModalidadAcceso,
            );

            const boletosActivos: Array<{
                idBoleto: number;
                idUsuario: number;
                correo: string;
                nombre: string;
                apellidoPa: string;
            }> = await manager.query(
                `SELECT b."idBoleto", u."idUsuario", u."correo", u."nombre", u."apellidoPa"
                 FROM "asistenteEvento" ae
                 INNER JOIN "boleto" b ON ae."idBoleto" = b."idBoleto"
                 INNER JOIN "usuario" u ON ae."idUsuario" = u."idUsuario"
                 WHERE ae."idSubEvento" = $1
                   AND b."idEstadoBoleto" = $2
                 ORDER BY b."fechaGeneracion" ASC, b."idBoleto" ASC
                 FOR UPDATE OF b`,
                [sub.idSubEvento, EstadoBoleto.VALIDO],
            );

            const excedentes =
                boletosActivos.length > cupoEfectivo
                    ? boletosActivos.slice(Math.max(0, cupoEfectivo))
                    : [];

            if (excedentes.length > 0) {
                const idsExcedentes = excedentes.map((b) => Number(b.idBoleto));
                await manager.query(
                    `UPDATE "boleto"
                     SET "idEstadoBoleto" = $1
                     WHERE "idBoleto" = ANY($2::int[])`,
                    [EstadoBoleto.CANCELADO, idsExcedentes],
                );
            }

            afectados.push({
                idEvento: Number(sub.idEvento),
                idSubEvento: Number(sub.idSubEvento),
                nombreEvento: sub.nombreEvento,
                nombreSubEvento: sub.nombreSubEvento,
                cupoEfectivo,
                organizador: sub.organizadorCorreo
                    ? {
                        correo: sub.organizadorCorreo,
                        nombreCompleto: [sub.organizadorNombre, sub.organizadorApellidoPa]
                            .filter(Boolean)
                            .join(' ')
                            .trim(),
                    }
                    : null,
                asistentesCancelados: excedentes.map((a) => ({
                    idUsuario: Number(a.idUsuario),
                    correo: a.correo,
                    nombreCompleto: [a.nombre, a.apellidoPa]
                        .filter(Boolean)
                        .join(' ')
                        .trim(),
                })),
            });
        }

        return afectados;
    }

    private async notificarEquipoDeshabilitado(
        nombreRecinto: string,
        numeroEquipo: number,
        aforoActual: number,
        afectados: SubeventoAfectadoPorEquipo[],
    ): Promise<void> {
        if (!this.mailService || afectados.length === 0) return;

        const envios: Promise<void>[] = [];

        for (const sub of afectados) {
            if (sub.organizador?.correo) {
                envios.push(
                    this.mailService.enviarNotificacionEquipoDeshabilitadoOrganizador({
                        destinatario: sub.organizador.correo,
                        nombreDestinatario: sub.organizador.nombreCompleto || 'Organizador',
                        nombreEvento: sub.nombreEvento,
                        nombreSubEvento: sub.nombreSubEvento,
                        nombreRecinto,
                        numeroEquipo,
                        aforoActual,
                        cupoEfectivo: sub.cupoEfectivo,
                        boletosCancelados: sub.asistentesCancelados.length,
                    }),
                );
            }

            for (const asistente of sub.asistentesCancelados) {
                if (!asistente.correo) continue;
                envios.push(
                    this.mailService.enviarNotificacionBoletoCanceladoPorFallaEquipo({
                        destinatario: asistente.correo,
                        nombreDestinatario: asistente.nombreCompleto || 'Usuario',
                        nombreEvento: sub.nombreEvento,
                        nombreSubEvento: sub.nombreSubEvento,
                        nombreRecinto,
                    }),
                );
            }
        }

        await Promise.allSettled(envios);
    }

    // Cambiamos el estado de un equipo y recalculamos el aforo del laboratorio desde estadoEquipo
    async cambiarEstadoEquipo(
        idEquipo: number,
        estado: boolean,
        idUsuarioActor?: number,
    ) {
        let eventosCancelados: EventoCanceladoNotificacion[] = [];
        let subeventosAfectadosPorEquipo: SubeventoAfectadoPorEquipo[] = [];
        let nombreRecintoAfectado = '';
        let numeroEquipoAfectado = 0;

        const resultado = await this.dataSource.transaction(async (manager) => {
            const equipo = await manager.findOneBy(EstadoEquipoEntity, {
                idEstadoEquipo: idEquipo,
            });
            if (!equipo) {
                throw new NotFoundException('Equipo no encontrado.');
            }

            // Actualizar estado del equipo
            equipo.estado = estado;
            await manager.save(equipo);

            // Recalcular el aforo del laboratorio contando los equipos habilitados
            const equiposHabilitados = await manager.count(EstadoEquipoEntity, {
                where: { idRecinto: equipo.idRecinto, estado: true },
            });

            const recinto = await manager.findOneBy(RecintoEntity, {
                idRecinto: equipo.idRecinto,
            });
            if (!recinto) {
                throw new NotFoundException('Recinto no encontrado al intentar recalcular.');
            }

            recinto.aforo = equiposHabilitados;
            nombreRecintoAfectado = recinto.nombre;
            numeroEquipoAfectado = equipo.numeroEquipo;

            // Inhabilitación preventiva automática si llega a 0 equipos (aforo = 0)
            if (equiposHabilitados === 0) {
                recinto.idEstadoRecinto = EstadoRecinto.INHABILITADO;
            }

            await manager.save(recinto);

            if (equiposHabilitados === 0) {
                eventosCancelados = await this.cancelarEventosActivosPorRecinto(
                    manager,
                    recinto,
                    idUsuarioActor,
                );
            } else if (estado === false) {
                subeventosAfectadosPorEquipo =
                    await this.ajustarSubeventosPorEquipoDeshabilitado(
                        manager,
                        recinto,
                        equiposHabilitados,
                    );
            }

            const totalBoletosCancelados = subeventosAfectadosPorEquipo.reduce(
                (acc, item) => acc + item.asistentesCancelados.length,
                0,
            );

            return {
                mensaje: 'Operación exitosa, estado del equipo actualizado',
                equipo,
                aforo: recinto.aforo,
                idEstadoRecinto: recinto.idEstadoRecinto,
                eventosCancelados: eventosCancelados.length,
                boletosCancelados: totalBoletosCancelados,
            };
        });

        if (eventosCancelados.length > 0 && nombreRecintoAfectado) {
            const motivo = `El recinto "${nombreRecintoAfectado}" fue inhabilitado automáticamente al quedarse sin equipos funcionales disponibles.`;
            void this.notificarCancelacionesPorRecinto(
                nombreRecintoAfectado,
                motivo,
                eventosCancelados,
            );
        } else if (
            subeventosAfectadosPorEquipo.length > 0 &&
            nombreRecintoAfectado
        ) {
            void this.notificarEquipoDeshabilitado(
                nombreRecintoAfectado,
                numeroEquipoAfectado,
                resultado.aforo,
                subeventosAfectadosPorEquipo,
            );
        }

        return resultado;
    }

    async buscarRecinto(idRecinto: number) {
        const recinto = await this.recintoRepository.findOneBy({ idRecinto });
        if (!recinto || recinto.idEstadoRecinto !== EstadoRecinto.HABILITADO) {
            return false;
        }
        return true;
    }

    // Validación de recinto y aforo de equipos disponibles al solicitar evento
    async validarRecinto(
        idRecinto: number,
        idModalidadAcceso?: ModalidadAcceso,
        cupoMaximo?: number | null,
    ) {
        const recinto = await this.recintoRepository.findOneBy({ idRecinto });

        if (!recinto) {
            throw new NotFoundException(`El recinto con ID ${idRecinto} no fue encontrado.`);
        }

        if (recinto.idEstadoRecinto !== EstadoRecinto.HABILITADO) {
            throw new ConflictException(
                `El recinto "${recinto.nombre}" no está disponible por encontrarse inhabilitado o en mantenimiento (RN-34).`,
            );
        }

        const modalidadEfectiva =
            idModalidadAcceso ??
            (esLaboratorioRecinto(idRecinto)
                ? ModalidadAcceso.QR_GENERAL
                : ModalidadAcceso.ACCESO_LIBRE);

        const errorModalidad = validarModalidadEnRecinto(idRecinto, modalidadEfectiva);
        if (errorModalidad) {
            throw new BadRequestException(errorModalidad);
        }

        const aforoReal = await this.obtenerAforoReal(recinto);

        if (esLaboratorioRecinto(idRecinto) && aforoReal <= 0) {
            throw new ConflictException(
                `El laboratorio "${recinto.nombre}" no cuenta con equipos de cómputo habilitados disponibles.`,
            );
        }

        const errorCupo = validarCupoMaximo(cupoMaximo, aforoReal, modalidadEfectiva);
        if (errorCupo) {
            throw new BadRequestException(errorCupo);
        }

        return true;
    }

    // Consulta la agenda y disponibilidad de horarios en una fecha específica
    async obtenerAgendaEspacio(idRecinto: number, fecha: string) {
        if (!fecha) {
            throw new BadRequestException('El parámetro "fecha" es requerido (formato YYYY-MM-DD).');
        }

        if (!/^\d{4}-\d{2}-\d{2}$/.test(fecha)) {
            throw new BadRequestException('El formato de la fecha debe ser YYYY-MM-DD.');
        }

        const recinto = await this.recintoRepository.findOneBy({ idRecinto });
        if (!recinto) {
            throw new NotFoundException(`El espacio físico con ID ${idRecinto} no fue encontrado.`);
        }

        // Rechazar si el espacio se encuentra inhabilitado
        if (recinto.idEstadoRecinto !== EstadoRecinto.HABILITADO) {
            throw new ConflictException(
                `El recinto "${recinto.nombre}" se encuentra inhabilitado y no tiene horarios disponibles (RN-34).`,
            );
        }

        const aforoActual = await this.obtenerAforoReal(recinto);

        const subEventos = await this.subEventoRepository
            .createQueryBuilder('subevento')
            .innerJoinAndSelect('subevento.fecha', 'fecha')
            .innerJoinAndSelect('subevento.evento', 'evento')
            .where('subevento.idRecinto = :idRecinto', { idRecinto })
            .andWhere('fecha.fecha = :fecha', { fecha })
            .andWhere('subevento.estado != :estadoCancelado', {
                estadoCancelado: EstadoSubEvento.CANCELADO,
            })
            .andWhere('evento.idEstadoEvento NOT IN (:...estadosExcluidos)', {
                estadosExcluidos: [EstadoEvento.CANCELADO, EstadoEvento.RECHAZADO],
            })
            .orderBy('fecha.horaInicio', 'ASC')
            .getMany();

        return {
            espacio: {
                idRecinto: recinto.idRecinto,
                nombre: recinto.nombre,
                aforo: aforoActual,
                idEstadoRecinto: recinto.idEstadoRecinto,
            },
            fecha,
            totalEventos: subEventos.length,
            agenda: subEventos.map((sub) => ({
                idSubEvento: sub.idSubEvento,
                nombreSubevento: sub.nombre,
                idEvento: sub.idEvento,
                nombreEvento: sub.evento?.nombre ?? '',
                idEstadoEvento: sub.evento?.idEstadoEvento,
                estadoSubEvento: sub.estado,
                idModalidadAcceso: sub.idModalidadAcceso,
                horaInicio: sub.fecha?.horaInicio ?? '',
                horaFin: sub.fecha?.horaFin ?? '',
            })),
        };
    }
}