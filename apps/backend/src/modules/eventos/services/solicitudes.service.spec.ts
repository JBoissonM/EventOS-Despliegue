import { describe, expect, it } from 'bun:test';
import {
  AlcanceEvento,
  EstadoEvento,
  EstadoRecinto,
  EstadoSubEvento,
  ModalidadAcceso,
  RecintoId,
  TipoCuentaUsuario,
} from '@eventos/shared';
import { SolicitudesService } from './solicitudes.service';

describe('SolicitudesService - Sincronización FIFO de invitados en eventos privados', () => {
  it('al reducir aforo en evento privado retira excedentes FIFO y recorta invitaciones al nuevo aforo', async () => {
    const queriesEjecutadas: Array<{ sql: string; params?: any[] }> = [];

    const recintoDestino = {
      idRecinto: RecintoId.SALA_14,
      nombre: 'Sala 14',
      aforo: 2,
      idEstadoRecinto: 1,
    };

    const qbMock: any = {
      innerJoin: () => qbMock,
      where: () => qbMock,
      andWhere: () => qbMock,
      getOne: async () => null,
    };

    const managerMock = {
      getRepository: () => ({
        findOne: async () => recintoDestino,
        createQueryBuilder: () => qbMock,
      }),
      find: async () => [
        {
          idSubEvento: 100,
          idEvento: 15,
          idRecinto: 1,
          idFecha: 50,
          idModalidadAcceso: ModalidadAcceso.QR_GENERAL,
          estado: EstadoSubEvento.ACEPTADO,
          nombre: 'Charla',
          descripcion: 'Desc',
        },
      ],
      update: async () => {},
      save: async (_entity: any, obj: any) => obj,
      query: async (sql: string, params?: any[]) => {
        queriesEjecutadas.push({ sql, params });
        if (sql.includes('FOR UPDATE OF b')) {
          return [
            {
              idBoleto: 1,
              idUsuario: 11,
              correo: 'u1@ipn.mx',
              nombre: 'Uno',
              apellidoPa: 'A',
            },
            {
              idBoleto: 2,
              idUsuario: 12,
              correo: 'u2@ipn.mx',
              nombre: 'Dos',
              apellidoPa: 'B',
            },
            {
              idBoleto: 3,
              idUsuario: 13,
              correo: 'u3@ipn.mx',
              nombre: 'Tres',
              apellidoPa: 'C',
            },
          ];
        }
        return [];
      },
    };

    const service = new SolicitudesService(
      {
        findOneBy: async () => ({
          idEvento: 15,
          nombre: 'Privado FIFO',
          idAlcance: AlcanceEvento.PRIVADO,
          idEstadoEvento: EstadoEvento.ACEPTADO,
          idOrganizador: 1,
        }),
      } as any,
      {} as any,
      {} as any,
      {} as any,
      {} as any,
      {} as any,
      {} as any,
      {
        transaction: async (cb: (m: any) => Promise<void>) => cb(managerMock),
      } as any,
      {
        enviarCorreoACambioRecintoConservado: async () => {},
        enviarCorreoDCancelacionSobrecupoFifo: async () => {},
      } as any,
    );

    const fechaValida = `${new Date().getFullYear()}-12-15`;

    await service.aplicarModificacionLogisticaDirecta(
      15,
      [
        {
          idSubEvento: 100,
          nombre: 'Charla',
          descripcion: 'Desc',
          idRecinto: RecintoId.SALA_14,
          idModalidadAcceso: ModalidadAcceso.QR_GENERAL,
          fecha: fechaValida,
          horaInicio: '10:00',
          horaFin: '12:00',
        },
      ],
      1,
      'Ajuste de recinto',
    );

    const deleteExcedentes = queriesEjecutadas.find((q) =>
      q.sql.includes('DELETE FROM "invitacionEvento" ie'),
    );
    expect(deleteExcedentes).toBeDefined();
    expect(deleteExcedentes?.params?.[0]).toBe(100);
    expect(deleteExcedentes?.params?.[1]).toEqual([13]);

    const trimInvitaciones = queriesEjecutadas.find((q) =>
      q.sql.includes('OFFSET $4'),
    );
    expect(trimInvitaciones).toBeDefined();
    expect(trimInvitaciones?.params?.[0]).toBe(100);
    expect(trimInvitaciones?.params?.[3]).toBe(2);
  });

  it('al reducir cupoMaximo en el mismo recinto y modalidad dispara recorte FIFO y correos correspondientes', async () => {
    const queriesEjecutadas: Array<{ sql: string; params?: any[] }> = [];
    const correosD: any[] = [];
    const correosA: any[] = [];

    const recintoSala14 = {
      idRecinto: RecintoId.SALA_14,
      nombre: 'Sala 14',
      aforo: 100,
      idEstadoRecinto: 1,
    };

    const qbMock: any = {
      innerJoin: () => qbMock,
      where: () => qbMock,
      andWhere: () => qbMock,
      getOne: async () => null,
    };

    const managerMock = {
      getRepository: () => ({
        findOne: async () => recintoSala14,
        createQueryBuilder: () => qbMock,
      }),
      find: async () => [
        {
          idSubEvento: 100,
          idEvento: 15,
          idRecinto: RecintoId.SALA_14,
          idFecha: 50,
          cupoMaximo: 80,
          idModalidadAcceso: ModalidadAcceso.QR_GENERAL,
          estado: EstadoSubEvento.ACEPTADO,
          nombre: 'Taller',
          descripcion: 'Desc',
        },
      ],
      update: async () => {},
      save: async (_entity: any, obj: any) => obj,
      query: async (sql: string, params?: any[]) => {
        queriesEjecutadas.push({ sql, params });
        if (sql.includes('FOR UPDATE OF b')) {
          return [
            {
              idBoleto: 1,
              idUsuario: 11,
              correo: 'u1@ipn.mx',
              nombre: 'Uno',
              apellidoPa: 'A',
            },
            {
              idBoleto: 2,
              idUsuario: 12,
              correo: 'u2@ipn.mx',
              nombre: 'Dos',
              apellidoPa: 'B',
            },
            {
              idBoleto: 3,
              idUsuario: 13,
              correo: 'u3@ipn.mx',
              nombre: 'Tres',
              apellidoPa: 'C',
            },
          ];
        }
        return [];
      },
    };

    const service = new SolicitudesService(
      {
        findOneBy: async () => ({
          idEvento: 15,
          nombre: 'Evento Cupo Reducido',
          idAlcance: AlcanceEvento.PUBLICO,
          idEstadoEvento: EstadoEvento.ACEPTADO,
          idOrganizador: 1,
        }),
      } as any,
      {} as any,
      {} as any,
      {} as any,
      {} as any,
      {} as any,
      {} as any,
      {
        transaction: async (cb: (m: any) => Promise<void>) => cb(managerMock),
      } as any,
      {
        enviarCorreoACambioRecintoConservado: async (p: any) => {
          correosA.push(p);
        },
        enviarCorreoDCancelacionSobrecupoFifo: async (p: any) => {
          correosD.push(p);
        },
      } as any,
    );

    const fechaValida = `${new Date().getFullYear()}-12-15`;

    await service.aplicarModificacionLogisticaDirecta(
      15,
      [
        {
          idSubEvento: 100,
          nombre: 'Taller',
          descripcion: 'Desc',
          idRecinto: RecintoId.SALA_14,
          idModalidadAcceso: ModalidadAcceso.QR_GENERAL,
          cupoMaximo: 2,
          fecha: fechaValida,
          horaInicio: '10:00',
          horaFin: '12:00',
        },
      ],
      1,
      'Acotación de cupo',
    );

    await new Promise((resolve) => setTimeout(resolve, 10));

    const cancelacionBoletos = queriesEjecutadas.find((q) =>
      q.sql.includes('UPDATE boleto'),
    );
    expect(cancelacionBoletos).toBeDefined();
    expect(cancelacionBoletos?.params?.[1]).toEqual([3]);
    expect(correosD).toHaveLength(1);
    expect(correosD[0].destinatario).toBe('u3@ipn.mx');
    expect(correosA).toHaveLength(0);
  });

  it('validarSubeventos rechaza cupoMaximo mayor al aforo físico del recinto', async () => {
    const recintoSala14 = {
      idRecinto: RecintoId.SALA_14,
      nombre: 'Sala 14',
      aforo: 100,
      idEstadoRecinto: 1,
    };
    const qbMock: any = {
      innerJoin: () => qbMock,
      where: () => qbMock,
      andWhere: () => qbMock,
      getOne: async () => null,
    };
    const managerMock: any = {
      getRepository: () => ({
        findOne: async () => recintoSala14,
        createQueryBuilder: () => qbMock,
      }),
    };
    const service = new SolicitudesService(
      {} as any,
      {} as any,
      {} as any,
      {} as any,
      {} as any,
      {} as any,
      {} as any,
      {} as any,
      {} as any,
    );
    const fechaValida = `${new Date().getFullYear()}-12-15`;

    await expect(
      service.validarSubeventos(
        [
          {
            nombre: 'Taller',
            descripcion: 'Desc',
            idRecinto: RecintoId.SALA_14,
            idModalidadAcceso: ModalidadAcceso.QR_GENERAL,
            cupoMaximo: 101,
            fecha: fechaValida,
            horaInicio: '10:00',
            horaFin: '12:00',
          },
        ],
        undefined,
        managerMock,
      ),
    ).rejects.toThrow(/no puede exceder el aforo físico vigente/);
  });
});

describe('SolicitudesService - fechaAprobacion y orden de aprobadas', () => {
  it('asigna fechaAprobacion al aprobar una solicitud en proceso', async () => {
    const updatesEvento: Array<{ id: number; payload: Record<string, any> }> =
      [];

    const service = new SolicitudesService(
      {
        findOneBy: async () => ({
          idEvento: 42,
          idEstadoEvento: EstadoEvento.ENPROCESO,
          idOrganizador: 7,
        }),
        update: async (id: number, payload: Record<string, any>) => {
          updatesEvento.push({ id, payload });
        },
      } as any,
      {} as any,
      {
        update: async () => {},
        find: async () => [
          {
            idSubEvento: 101,
            recinto: {
              idRecinto: RecintoId.SALA_14,
              nombre: 'Sala 14',
              idEstadoRecinto: EstadoRecinto.HABILITADO,
            },
          },
        ],
        findBy: async () => [{ idSubEvento: 101 }],
      } as any,
      {
        save: async () => {},
      } as any,
      {
        findOne: async () => null,
      } as any,
      {} as any,
      {} as any,
      {} as any,
      {} as any,
    );

    await service.aprobarSolicitud(42, 1);

    expect(updatesEvento).toHaveLength(1);
    expect(updatesEvento[0].id).toBe(42);
    expect(updatesEvento[0].payload.idEstadoEvento).toBe(EstadoEvento.ACEPTADO);
    expect(updatesEvento[0].payload.fechaAprobacion).toBeInstanceOf(Date);
  });

  it('rechaza aprobar una solicitud pendiente si algún recinto asignado está inhabilitado', async () => {
    const updatesEvento: Array<{ id: number; payload: Record<string, any> }> =
      [];

    const service = new SolicitudesService(
      {
        findOneBy: async () => ({
          idEvento: 43,
          idEstadoEvento: EstadoEvento.ENPROCESO,
          idOrganizador: 7,
        }),
        update: async (id: number, payload: Record<string, any>) => {
          updatesEvento.push({ id, payload });
        },
      } as any,
      {} as any,
      {
        update: async () => {},
        find: async () => [
          {
            idSubEvento: 102,
            recinto: {
              idRecinto: RecintoId.SALA_14,
              nombre: 'Sala 14',
              idEstadoRecinto: EstadoRecinto.INHABILITADO,
            },
          },
        ],
      } as any,
      {
        save: async () => {},
      } as any,
      {
        findOne: async () => null,
      } as any,
      {} as any,
      {} as any,
      {} as any,
      {} as any,
    );

    await expect(service.aprobarSolicitud(43, 1)).rejects.toThrow(
      /se encuentra inhabilitado o en mantenimiento/,
    );
    expect(updatesEvento).toHaveLength(0);
  });

  it('asigna fechaAprobacion en autoaprobación y la omite en solicitudes pendientes', async () => {
    const eventosCreados: any[] = [];

    const crearServicio = (usuario: {
      tipoCuenta: TipoCuentaUsuario;
      esJefeAcademia: boolean;
    }) => {
      const service = new SolicitudesService(
        {
          create: (data: any) => ({ ...data }),
        } as any,
        {
          findOneBy: async () => usuario,
        } as any,
        {} as any,
        {} as any,
        {} as any,
        {} as any,
        {} as any,
        {} as any,
        {} as any,
      );
      (service as any).crearEvento = async (evento: any) => {
        eventosCreados.push(evento);
        return { evento };
      };
      return service;
    };

    const dtoBase: any = {
      nombre: 'Evento de prueba',
      descripcion: 'Descripción',
      justificacion: 'Justificación',
      idAlcance: AlcanceEvento.PUBLICO,
      poster: 'posters/test.png',
      subeventos: [],
    };

    await crearServicio({
      tipoCuenta: TipoCuentaUsuario.INTERNO,
      esJefeAcademia: true,
    }).registrarSolicitud(10, dtoBase);

    await crearServicio({
      tipoCuenta: TipoCuentaUsuario.INTERNO,
      esJefeAcademia: false,
    }).registrarSolicitud(11, dtoBase);

    expect(eventosCreados[0].idEstadoEvento).toBe(EstadoEvento.ACEPTADO);
    expect(eventosCreados[0].fechaAprobacion).toBeInstanceOf(Date);
    expect(eventosCreados[1].idEstadoEvento).toBe(EstadoEvento.ENPROCESO);
    expect(eventosCreados[1].fechaAprobacion).toBeUndefined();
  });

  it('ordena solicitudes aprobadas por esUrgente DESC, fechaAprobacion DESC (NULLS LAST) e idEvento DESC', async () => {
    const opcionesFind: any[] = [];

    const service = new SolicitudesService(
      {
        find: async (opts: any) => {
          opcionesFind.push(opts);
          return [];
        },
      } as any,
      {
        find: async () => [],
      } as any,
      {} as any,
      {} as any,
      {
        find: async () => [],
      } as any,
      {} as any,
      {
        resolvePublicUrl: (p: string) => p,
      } as any,
      {} as any,
      {} as any,
    );

    await service.listarSolicitudesPorEstado('Aprobado');
    await service.listarSolicitudesPorEstado('Pendiente');

    expect(opcionesFind[0].order).toEqual({
      esUrgente: 'DESC',
      fechaAprobacion: { direction: 'DESC', nulls: 'LAST' },
      idEvento: 'DESC',
    });
    expect(opcionesFind[1].order).toEqual({
      esUrgente: 'DESC',
      idEvento: 'DESC',
    });
  });
});

describe('SolicitudesService - depurarSolicitudesVencidas', () => {
  it('rechaza solicitudes nuevas y modificaciones pendientes vencidas, registra en bitácora con actor null y envía correos diferenciados', async () => {
    const updatesRealizados: Array<{
      entity: string;
      criteria: any;
      payload: Record<string, any>;
    }> = [];
    const bitacoraGuardada: any[] = [];
    const correosEnviados: any[] = [];
    const queriesEjecutadas: string[] = [];

    const fechaVencida = '2020-01-15';
    const fechaFutura = `${new Date().getFullYear() + 1}-05-10`;

    const managerMock = {
      query: async (sql: string) => {
        queriesEjecutadas.push(sql);
        if (sql.includes('FROM evento e')) {
          return [
            {
              idEvento: 101,
              nombre: 'Congreso Vencido',
              idOrganizador: 11,
            },
          ];
        }
        if (sql.includes('FROM "solicitudModificacion" sm')) {
          return [
            {
              idSolicitudModificacion: 55,
              idEvento: 202,
              subeventosPropuestos: [
                {
                  idRecinto: 1,
                  fecha: fechaVencida,
                  horaInicio: '10:00',
                  horaFin: '12:00',
                  nombre: 'Charla propuesta vencida',
                  descripcion: 'Desc',
                },
              ],
              nombreEvento: 'Evento Aprobado Vigente',
              idOrganizador: 22,
              idEstadoEvento: EstadoEvento.ACEPTADO,
            },
            {
              idSolicitudModificacion: 56,
              idEvento: 203,
              subeventosPropuestos: [
                {
                  idRecinto: 1,
                  fecha: fechaFutura,
                  horaInicio: '10:00',
                  horaFin: '12:00',
                  nombre: 'Charla futura',
                  descripcion: 'Desc',
                },
              ],
              nombreEvento: 'Evento Modificacion Futura',
              idOrganizador: 22,
              idEstadoEvento: EstadoEvento.ACEPTADO,
            },
          ];
        }
        return [];
      },
      update: async (entity: any, criteria: any, payload: Record<string, any>) => {
        updatesRealizados.push({
          entity: entity?.name ?? String(entity),
          criteria,
          payload,
        });
      },
      find: async (entity: any) => {
        if (entity?.name === 'SubEventoEntity') {
          if (
            updatesRealizados.some(
              (u) => u.entity === 'SolicitudModificacionEntity',
            )
          ) {
            return [
              {
                idSubEvento: 302,
                idEvento: 202,
                idRecinto: 1,
                idModalidadAcceso: ModalidadAcceso.ACCESO_LIBRE,
                estado: EstadoSubEvento.ACEPTADO,
                nombre: 'Charla original',
                descripcion: 'Desc',
                fecha: {
                  fecha: fechaFutura,
                  horaInicio: '09:00',
                  horaFin: '11:00',
                },
              },
            ];
          }
          return [
            {
              idSubEvento: 301,
              idEvento: 101,
              estado: EstadoSubEvento.CANCELADO,
            },
          ];
        }
        return [];
      },
      save: async (_entity: any, payload: any) => {
        if (Array.isArray(payload)) {
          bitacoraGuardada.push(...payload);
        } else {
          bitacoraGuardada.push(payload);
        }
        return payload;
      },
    };

    const service = new SolicitudesService(
      {} as any,
      {
        find: async () => [
          {
            idUsuario: 11,
            correo: 'org1@ipn.mx',
            nombre: 'Ana',
            apellidoPa: 'López',
          },
          {
            idUsuario: 22,
            correo: 'org2@ipn.mx',
            nombre: 'Luis',
            apellidoPa: 'Pérez',
          },
        ],
      } as any,
      {} as any,
      {} as any,
      {} as any,
      {} as any,
      {} as any,
      {
        transaction: async (cb: (m: any) => Promise<void>) => cb(managerMock),
      } as any,
      {
        enviarNotificacionSolicitudVencida: async (payload: any) => {
          correosEnviados.push(payload);
        },
      } as any,
    );

    await service.depurarSolicitudesVencidas();
    await new Promise((r) => setTimeout(r, 10));

    expect(
      queriesEjecutadas.every((sql) => sql.includes('SKIP LOCKED')),
    ).toBe(true);

    const updateEvento101 = updatesRealizados.find(
      (u) => u.entity === 'EventoEntity' && u.payload.idEstadoEvento !== undefined,
    );
    expect(updateEvento101?.payload.idEstadoEvento).toBe(EstadoEvento.RECHAZADO);
    expect(updateEvento101?.payload.esUrgente).toBe(false);
    expect(updateEvento101?.payload.motivoRechazo).toContain(
      'rechazada automáticamente',
    );

    const updateSubEvento = updatesRealizados.find(
      (u) => u.entity === 'SubEventoEntity',
    );
    expect(updateSubEvento?.payload.estado).toBe(EstadoSubEvento.CANCELADO);

    const updateMod55 = updatesRealizados.find(
      (u) => u.entity === 'SolicitudModificacionEntity',
    );
    expect(updateMod55?.criteria).toBe(55);
    expect(updateMod55?.payload.estado).toBe('Rechazado');
    expect(updateMod55?.payload.motivoRechazo).toContain(
      'conserva su programación original',
    );

    expect(bitacoraGuardada).toHaveLength(2);
    expect(bitacoraGuardada[0]).toMatchObject({
      idEvento: 101,
      idSubEvento: 301,
      idUsuarioActor: null,
      idEstadoEvento: EstadoEvento.RECHAZADO,
    });
    expect(bitacoraGuardada[1]).toMatchObject({
      idEvento: 202,
      idSubEvento: 302,
      idUsuarioActor: null,
      idEstadoEvento: EstadoEvento.ACEPTADO,
    });

    expect(correosEnviados).toHaveLength(2);
    expect(correosEnviados[0]).toMatchObject({
      destinatario: 'org1@ipn.mx',
      nombreEvento: 'Congreso Vencido',
      tipo: 'nueva',
    });
    expect(correosEnviados[1]).toMatchObject({
      destinatario: 'org2@ipn.mx',
      nombreEvento: 'Evento Aprobado Vigente',
      tipo: 'modificacion',
    });
  });

  it('omite SKIP LOCKED cuando se depura un idEvento específico', async () => {
    const queriesEjecutadas: string[] = [];

    const service = new SolicitudesService(
      {} as any,
      {} as any,
      {} as any,
      {} as any,
      {} as any,
      {} as any,
      {} as any,
      {
        transaction: async (cb: (m: any) => Promise<void>) =>
          cb({
            query: async (sql: string) => {
              queriesEjecutadas.push(sql);
              return [];
            },
          }),
      } as any,
      {} as any,
    );

    await service.depurarSolicitudesVencidas(77);

    expect(queriesEjecutadas).toHaveLength(2);
    expect(queriesEjecutadas[0]).toContain('FOR UPDATE OF e');
    expect(queriesEjecutadas[0]).not.toContain('SKIP LOCKED');
    expect(queriesEjecutadas[1]).toContain('FOR UPDATE OF sm');
    expect(queriesEjecutadas[1]).not.toContain('SKIP LOCKED');
  });
});

describe('SolicitudesService - notificaciones por correo de dictamen', () => {
  const crearServicioParaDictamen = (opts: {
    evento: Record<string, any>;
    solicitudPendiente?: Record<string, any> | null;
    notificaciones: any[];
  }) => {
    const service = new SolicitudesService(
      {
        findOneBy: async () => opts.evento,
        update: async () => {},
      } as any,
      {
        findOneBy: async ({ idUsuario }: { idUsuario: number }) =>
          idUsuario === opts.evento.idOrganizador
            ? {
                idUsuario,
                correo: 'organizador@ipn.mx',
                nombre: 'Ana',
                apellidoPa: 'López',
              }
            : null,
      } as any,
      {
        update: async () => {},
        find: async () => [
          {
            idSubEvento: 101,
            recinto: {
              idRecinto: RecintoId.SALA_14,
              nombre: 'Sala 14',
              idEstadoRecinto: EstadoRecinto.HABILITADO,
            },
          },
        ],
        findBy: async () => [{ idSubEvento: 101 }],
      } as any,
      {
        save: async () => {},
      } as any,
      {
        findOne: async () => opts.solicitudPendiente ?? null,
      } as any,
      {} as any,
      {} as any,
      {
        transaction: async (cb: (m: any) => Promise<void>) =>
          cb({
            update: async () => {},
            save: async () => {},
          }),
      } as any,
      {
        enviarNotificacionDictamenSolicitud: async (payload: any) => {
          opts.notificaciones.push(payload);
        },
      } as any,
    );

    (service as any).depurarSolicitudesVencidas = async () => 0;
    (service as any).aplicarModificacionLogisticaDirecta = async () => {};
    (service as any).recalcularUrgenciaEvento = async () => [
      { idSubEvento: 101 },
    ];

    return service;
  };

  it('envía correo al organizador al aprobar una solicitud nueva', async () => {
    const notificaciones: any[] = [];
    const service = crearServicioParaDictamen({
      evento: {
        idEvento: 10,
        nombre: 'Congreso IA',
        idEstadoEvento: EstadoEvento.ENPROCESO,
        idOrganizador: 5,
      },
      notificaciones,
    });

    await service.aprobarSolicitud(10, 1);
    await Promise.resolve();

    expect(notificaciones).toHaveLength(1);
    expect(notificaciones[0]).toMatchObject({
      destinatario: 'organizador@ipn.mx',
      nombreDestinatario: 'Ana López',
      idEvento: 10,
      nombreEvento: 'Congreso IA',
      dictamen: 'aprobada',
      tipo: 'nueva',
    });
  });

  it('envía correo al organizador al aprobar una solicitud de modificación', async () => {
    const notificaciones: any[] = [];
    const service = crearServicioParaDictamen({
      evento: {
        idEvento: 11,
        nombre: 'Taller Redes',
        idEstadoEvento: EstadoEvento.ACEPTADO,
        idOrganizador: 6,
      },
      solicitudPendiente: {
        idSolicitudModificacion: 88,
        subeventosPropuestos: [],
        motivoModificacion: 'Cambio de sala',
      },
      notificaciones,
    });

    await service.aprobarSolicitud(11, 1);
    await Promise.resolve();

    expect(notificaciones).toHaveLength(1);
    expect(notificaciones[0]).toMatchObject({
      destinatario: 'organizador@ipn.mx',
      idEvento: 11,
      nombreEvento: 'Taller Redes',
      dictamen: 'aprobada',
      tipo: 'modificacion',
    });
  });

  it('envía correo con motivo al rechazar una solicitud nueva', async () => {
    const notificaciones: any[] = [];
    const service = crearServicioParaDictamen({
      evento: {
        idEvento: 12,
        nombre: 'Hackathon ESCOM',
        idEstadoEvento: EstadoEvento.ENPROCESO,
        idOrganizador: 7,
      },
      notificaciones,
    });

    await service.rechazarSolicitud(
      12,
      1,
      'Falta de disponibilidad del recinto en la fecha u horario solicitado',
    );
    await Promise.resolve();

    expect(notificaciones).toHaveLength(1);
    expect(notificaciones[0]).toMatchObject({
      destinatario: 'organizador@ipn.mx',
      idEvento: 12,
      nombreEvento: 'Hackathon ESCOM',
      dictamen: 'rechazada',
      tipo: 'nueva',
      motivoRechazo:
        'Falta de disponibilidad del recinto en la fecha u horario solicitado',
    });
  });

  it('envía correo con motivo al rechazar una solicitud de modificación', async () => {
    const notificaciones: any[] = [];
    const service = crearServicioParaDictamen({
      evento: {
        idEvento: 13,
        nombre: 'Seminario Web',
        idEstadoEvento: EstadoEvento.ACEPTADO,
        idOrganizador: 8,
      },
      solicitudPendiente: {
        idSolicitudModificacion: 99,
      },
      notificaciones,
    });

    await service.rechazarSolicitud(
      13,
      1,
      'Aforo o modalidad de acceso incompatible con el recinto solicitado',
    );
    await Promise.resolve();

    expect(notificaciones).toHaveLength(1);
    expect(notificaciones[0]).toMatchObject({
      destinatario: 'organizador@ipn.mx',
      idEvento: 13,
      nombreEvento: 'Seminario Web',
      dictamen: 'rechazada',
      tipo: 'modificacion',
      motivoRechazo:
        'Aforo o modalidad de acceso incompatible con el recinto solicitado',
    });
  });
});
