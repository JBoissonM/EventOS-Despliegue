import { describe, expect, it } from 'bun:test';
import {
  EstadoBoleto,
  EstadoEvento,
  EstadoRecinto,
  EstadoSubEvento,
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
});
