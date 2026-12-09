import { describe, expect, it } from 'bun:test';
import {
  EstadoBoleto,
  EstadoEvento,
  EstadoRecinto,
  EstadoSubEvento,
  ModalidadAcceso,
  RecintoId,
} from '@eventos/shared';
import { RecintoService } from './recinto.service';

describe('RecintoService - Cancelación y notificación al inhabilitar recinto', () => {
  it('cancela eventos activos (publicados y pendientes), invalida boletos y notifica a organizador y asistentes', async () => {
    const queries: Array<{ sql: string; params?: any[] }> = [];
    const updates: Array<{ entity: string; criteria: any; payload: any }> = [];
    const bitacoras: any[] = [];
    const correosEnviados: any[] = [];

    const recintoBase = {
      idRecinto: RecintoId.SALA_14,
      nombre: 'Sala 14',
      aforo: 30,
      idEstadoRecinto: EstadoRecinto.HABILITADO,
    };

    const managerMock: any = {
      save: async (entityOrObj: any, maybeObj?: any) => {
        if (maybeObj !== undefined) {
          if (entityOrObj?.name === 'BitacoraEventoEntity') {
            bitacoras.push(maybeObj);
          }
          return maybeObj;
        }
        return entityOrObj;
      },
      update: async (entity: any, criteria: any, payload: any) => {
        updates.push({ entity: entity?.name ?? String(entity), criteria, payload });
      },
      findBy: async () => [{ idSubEvento: 501 }],
      query: async (sql: string, params?: any[]) => {
        queries.push({ sql, params });
        if (sql.includes('FROM "evento" e')) {
          return [
            { idEvento: 77, nombre: 'Curso de NestJS', idOrganizador: 12 },
          ];
        }
        if (sql.includes('FROM "asistenteEvento" ae')) {
          return [
            {
              idUsuario: 99,
              correo: 'asistente@alumno.ipn.mx',
              nombre: 'Luis',
              apellidoPa: 'Pérez',
            },
          ];
        }
        if (sql.includes('FROM "usuario" u')) {
          return [
            {
              correo: 'organizador@ipn.mx',
              nombre: 'Ana',
              apellidoPa: 'Gómez',
            },
          ];
        }
        return [];
      },
    };

    const service = new RecintoService(
      { findOneBy: async () => ({ ...recintoBase }) } as any,
      {} as any,
      { count: async () => 30 } as any,
      {
        transaction: async (cb: (m: any) => Promise<any>) => cb(managerMock),
      } as any,
      {
        enviarNotificacionCancelacionPorRecintoInhabilitado: async (
          payload: any,
        ) => {
          correosEnviados.push(payload);
        },
      } as any,
    );

    const result = await service.cambiarEstadoEspacio(
      RecintoId.SALA_14,
      EstadoRecinto.INHABILITADO,
      1,
    );

    // Esperar microtasks del envío no bloqueante
    await Promise.resolve();
    await Promise.resolve();

    expect(result.eventosCancelados).toBe(1);
    expect(result.recinto.idEstadoRecinto).toBe(EstadoRecinto.INHABILITADO);

    expect(
      updates.some(
        (u) =>
          u.entity === 'EventoEntity' &&
          u.criteria.idEvento === 77 &&
          u.payload.idEstadoEvento === EstadoEvento.CANCELADO,
      ),
    ).toBe(true);
    expect(
      updates.some(
        (u) =>
          u.entity === 'SubEventoEntity' &&
          u.criteria.idEvento === 77 &&
          u.payload.estado === EstadoSubEvento.CANCELADO,
      ),
    ).toBe(true);
    expect(
      queries.some(
        (q) =>
          q.sql.includes('UPDATE "boleto"') &&
          q.params?.[0] === EstadoBoleto.CANCELADO &&
          q.params?.[1] === 77,
      ),
    ).toBe(true);
    expect(bitacoras).toHaveLength(1);
    expect(bitacoras[0]).toMatchObject({
      idEvento: 77,
      idSubEvento: 501,
      idUsuarioActor: 1,
      idEstadoEvento: EstadoEvento.CANCELADO,
    });

    expect(correosEnviados).toHaveLength(2);
    expect(correosEnviados).toContainEqual(
      expect.objectContaining({
        destinatario: 'organizador@ipn.mx',
        destinatarioRol: 'organizador',
        nombreEvento: 'Curso de NestJS',
        nombreRecinto: 'Sala 14',
      }),
    );
    expect(correosEnviados).toContainEqual(
      expect.objectContaining({
        destinatario: 'asistente@alumno.ipn.mx',
        destinatarioRol: 'asistente',
        nombreEvento: 'Curso de NestJS',
        nombreRecinto: 'Sala 14',
      }),
    );
  });

  it('no cancela eventos ni envía correos cuando el recinto pasa a HABILITADO', async () => {
    const correosEnviados: any[] = [];
    let queryCalled = false;

    const service = new RecintoService(
      {
        findOneBy: async () => ({
          idRecinto: RecintoId.SALA_14,
          nombre: 'Sala 14',
          aforo: 30,
          idEstadoRecinto: EstadoRecinto.INHABILITADO,
        }),
      } as any,
      {} as any,
      { count: async () => 30 } as any,
      {
        transaction: async (cb: (m: any) => Promise<any>) =>
          cb({
            save: async (_entity: any, obj: any) => obj,
            query: async () => {
              queryCalled = true;
              return [];
            },
          }),
      } as any,
      {
        enviarNotificacionCancelacionPorRecintoInhabilitado: async (
          payload: any,
        ) => {
          correosEnviados.push(payload);
        },
      } as any,
    );

    const result = await service.cambiarEstadoEspacio(
      RecintoId.SALA_14,
      EstadoRecinto.HABILITADO,
      1,
    );

    await Promise.resolve();

    expect(result.eventosCancelados).toBe(0);
    expect(queryCalled).toBe(false);
    expect(correosEnviados).toHaveLength(0);
  });

  it('al deshabilitar un equipo con cupo menor al aforo avisa al organizador sin cancelar boletos', async () => {
    const correosOrganizador: any[] = [];
    const correosAsistente: any[] = [];
    const updates: any[] = [];
    const queries: Array<{ sql: string; params?: any[] }> = [];

    const managerMock: any = {
      findOneBy: async (entity: any) => {
        if (entity?.name === 'EstadoEquipoEntity') {
          return {
            idEstadoEquipo: 10,
            idRecinto: RecintoId.LABORATORIO_2104,
            numeroEquipo: 4,
            estado: true,
          };
        }
        return {
          idRecinto: RecintoId.LABORATORIO_2104,
          nombre: 'Laboratorio 2104',
          aforo: 3,
          idEstadoRecinto: EstadoRecinto.HABILITADO,
        };
      },
      save: async (obj: any) => obj,
      count: async () => 2,
      update: async (entity: any, criteria: any, payload: any) => {
        updates.push({ entity: entity?.name, criteria, payload });
      },
      query: async (sql: string, params?: any[]) => {
        queries.push({ sql, params });
        if (sql.includes('FROM "subEvento" se')) {
          return [
            {
              idSubEvento: 601,
              idEvento: 88,
              nombreSubEvento: 'Práctica 1',
              nombreEvento: 'Taller Linux',
              cupoMaximo: 2,
              idModalidadAcceso: ModalidadAcceso.QR_GENERAL,
              organizadorCorreo: 'org@ipn.mx',
              organizadorNombre: 'Sofía',
              organizadorApellidoPa: 'Ruiz',
            },
          ];
        }
        if (sql.includes('FROM "asistenteEvento" ae')) {
          return [
            { idBoleto: 201, idUsuario: 11, correo: 'a1@ipn.mx', nombre: 'A', apellidoPa: 'Uno' },
            { idBoleto: 202, idUsuario: 12, correo: 'a2@ipn.mx', nombre: 'B', apellidoPa: 'Dos' },
          ];
        }
        return [];
      },
    };

    const service = new RecintoService(
      {} as any,
      {} as any,
      {} as any,
      { transaction: async (cb: (m: any) => Promise<any>) => cb(managerMock) } as any,
      {
        enviarNotificacionEquipoDeshabilitadoOrganizador: async (p: any) => {
          correosOrganizador.push(p);
        },
        enviarNotificacionBoletoCanceladoPorFallaEquipo: async (p: any) => {
          correosAsistente.push(p);
        },
      } as any,
    );

    const res = await service.cambiarEstadoEquipo(10, false, 1);
    await Promise.resolve();
    await Promise.resolve();

    expect(res.aforo).toBe(2);
    expect(res.boletosCancelados).toBe(0);
    expect(updates).toHaveLength(0);
    expect(queries.some((q) => q.sql.includes('UPDATE "boleto"'))).toBe(false);
    expect(correosOrganizador).toHaveLength(1);
    expect(correosOrganizador[0]).toMatchObject({
      destinatario: 'org@ipn.mx',
      numeroEquipo: 4,
      aforoActual: 2,
      cupoEfectivo: 2,
      boletosCancelados: 0,
    });
    expect(correosAsistente).toHaveLength(0);
  });

  it('al deshabilitar un equipo con evento lleno al máximo cancela el boleto del último asistente y notifica a ambos', async () => {
    const correosOrganizador: any[] = [];
    const correosAsistente: any[] = [];
    const updates: any[] = [];
    const queries: Array<{ sql: string; params?: any[] }> = [];

    const managerMock: any = {
      findOneBy: async (entity: any) => {
        if (entity?.name === 'EstadoEquipoEntity') {
          return {
            idEstadoEquipo: 11,
            idRecinto: RecintoId.LABORATORIO_2104,
            numeroEquipo: 7,
            estado: true,
          };
        }
        return {
          idRecinto: RecintoId.LABORATORIO_2104,
          nombre: 'Laboratorio 2104',
          aforo: 3,
          idEstadoRecinto: EstadoRecinto.HABILITADO,
        };
      },
      save: async (obj: any) => obj,
      count: async () => 2,
      update: async (entity: any, criteria: any, payload: any) => {
        updates.push({ entity: entity?.name, criteria, payload });
      },
      query: async (sql: string, params?: any[]) => {
        queries.push({ sql, params });
        if (sql.includes('FROM "subEvento" se')) {
          return [
            {
              idSubEvento: 602,
              idEvento: 89,
              nombreSubEvento: 'Sesión Lab',
              nombreEvento: 'Curso Docker',
              cupoMaximo: 3,
              idModalidadAcceso: ModalidadAcceso.QR_GENERAL,
              organizadorCorreo: 'org2@ipn.mx',
              organizadorNombre: 'Carlos',
              organizadorApellidoPa: 'Méndez',
            },
          ];
        }
        if (sql.includes('FROM "asistenteEvento" ae')) {
          return [
            { idBoleto: 301, idUsuario: 21, correo: 'primero@ipn.mx', nombre: 'Primero', apellidoPa: 'A' },
            { idBoleto: 302, idUsuario: 22, correo: 'segundo@ipn.mx', nombre: 'Segundo', apellidoPa: 'B' },
            { idBoleto: 303, idUsuario: 23, correo: 'ultimo@ipn.mx', nombre: 'Último', apellidoPa: 'C' },
          ];
        }
        return [];
      },
    };

    const service = new RecintoService(
      {} as any,
      {} as any,
      {} as any,
      { transaction: async (cb: (m: any) => Promise<any>) => cb(managerMock) } as any,
      {
        enviarNotificacionEquipoDeshabilitadoOrganizador: async (p: any) => {
          correosOrganizador.push(p);
        },
        enviarNotificacionBoletoCanceladoPorFallaEquipo: async (p: any) => {
          correosAsistente.push(p);
        },
      } as any,
    );

    const res = await service.cambiarEstadoEquipo(11, false, 1);
    await Promise.resolve();
    await Promise.resolve();

    expect(res.aforo).toBe(2);
    expect(res.boletosCancelados).toBe(1);
    expect(updates).toContainEqual({
      entity: 'SubEventoEntity',
      criteria: { idSubEvento: 602 },
      payload: { cupoMaximo: 2 },
    });
    expect(
      queries.some(
        (q) =>
          q.sql.includes('UPDATE "boleto"') &&
          q.params?.[0] === EstadoBoleto.CANCELADO &&
          Array.isArray(q.params?.[1]) &&
          q.params[1].length === 1 &&
          q.params[1][0] === 303,
      ),
    ).toBe(true);
    expect(correosOrganizador).toHaveLength(1);
    expect(correosOrganizador[0]).toMatchObject({
      destinatario: 'org2@ipn.mx',
      numeroEquipo: 7,
      aforoActual: 2,
      cupoEfectivo: 2,
      boletosCancelados: 1,
    });
    expect(correosAsistente).toHaveLength(1);
    expect(correosAsistente[0]).toMatchObject({
      destinatario: 'ultimo@ipn.mx',
      nombreEvento: 'Curso Docker',
      nombreRecinto: 'Laboratorio 2104',
    });
  });
});
