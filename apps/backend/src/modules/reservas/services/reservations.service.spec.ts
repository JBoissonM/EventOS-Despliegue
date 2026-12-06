import { describe, expect, it } from 'bun:test';
import {
  AlcanceEvento,
  EstadoBoleto,
  EstadoSubEvento,
  ModalidadAcceso,
} from '@eventos/shared';
import { ReservationsService } from './reservations.service';

describe('ReservationsService - obtenerMisBoletos sin N+1 ni QR en listado', () => {
  it('consulta entidades por lote sin findOne, expira boletos vencidos y omite generar QR en lista', async () => {
    let findOneCalls = 0;
    let qrGenerateCalls = 0;
    const batchUpdates: Array<{ criteria: any; partial: any }> = [];
    const repoFindCalls: Record<string, number> = {
      boleto: 0,
      subEvento: 0,
      fecha: 0,
      evento: 0,
      recinto: 0,
      asiento: 0,
    };
    let ponentesQueryCalls = 0;

    const reservas = [
      { idUsuario: 7, idBoleto: 101, idSubEvento: 10 },
      { idUsuario: 7, idBoleto: 102, idSubEvento: 11 },
      { idUsuario: 7, idBoleto: 103, idSubEvento: 12 },
    ];

    const boletos = [
      {
        idBoleto: 101,
        idEstadoBoleto: EstadoBoleto.VALIDO,
        idAsiento: null,
        fechaGeneracion: '2026-12-01T10:00:00Z',
      },
      {
        idBoleto: 102,
        idEstadoBoleto: EstadoBoleto.VALIDO,
        idAsiento: null,
        fechaGeneracion: '2026-01-01T10:00:00Z',
      },
      {
        idBoleto: 103,
        idEstadoBoleto: EstadoBoleto.UTILIZADO,
        idAsiento: 55,
        fechaGeneracion: '2026-11-01T10:00:00Z',
      },
    ];

    const subEventos = [
      {
        idSubEvento: 10,
        idEvento: 1,
        nombre: 'Charla Futura',
        estado: EstadoSubEvento.ACEPTADO,
        idModalidadAcceso: ModalidadAcceso.QR_GENERAL,
        idFecha: 201,
        idRecinto: 301,
      },
      {
        idSubEvento: 11,
        idEvento: 1,
        nombre: 'Charla Pasada',
        estado: EstadoSubEvento.ACEPTADO,
        idModalidadAcceso: ModalidadAcceso.QR_GENERAL,
        idFecha: 202,
        idRecinto: 301,
      },
      {
        idSubEvento: 12,
        idEvento: 2,
        nombre: 'Obra Auditorio',
        estado: EstadoSubEvento.ACEPTADO,
        idModalidadAcceso: ModalidadAcceso.QR_MAPA,
        idFecha: 203,
        idRecinto: 302,
      },
    ];

    const fechas = [
      { idFecha: 201, fecha: '2099-12-10', horaInicio: '10:00:00', horaFin: '12:00:00' },
      { idFecha: 202, fecha: '2020-01-10', horaInicio: '10:00:00', horaFin: '12:00:00' },
      { idFecha: 203, fecha: '2020-02-10', horaInicio: '15:00:00', horaFin: '17:00:00' },
    ];

    const eventos = [
      { idEvento: 1, nombre: 'Congreso ESCOM', poster: 'poster1.jpg', idAlcance: AlcanceEvento.PUBLICO },
      { idEvento: 2, nombre: 'Gala ESCOM', poster: null, idAlcance: AlcanceEvento.INTERNO },
    ];

    const recintos = [
      { idRecinto: 301, nombre: 'Sala 14' },
      { idRecinto: 302, nombre: 'Auditorio Principal' },
    ];

    const asientos = [{ idAsiento: 55, fila: 'B', numero: 12 }];

    const makeFindOneGuard = (items: any[], key: string) => ({
      findOne: async ({ where }: any) => {
        findOneCalls += 1;
        const val = where?.[key];
        return items.find((item) => item[key] === val) ?? null;
      },
    });

    const service = new ReservationsService(
      {
        query: async (_sql: string, params: any[]) => {
          ponentesQueryCalls += 1;
          const ids = Array.isArray(params?.[0]) ? params[0] : [params?.[0]];
          return [
            {
              idSubEvento: 10,
              idPonente: 500,
              nombre: 'Ana',
              apellidoPa: 'López',
              apellidoMa: null,
              correo: 'ana@ipn.mx',
            },
          ].filter((p) => ids.includes(p.idSubEvento));
        },
      } as any,
      {
        generateQrCode: async () => {
          qrGenerateCalls += 1;
          return { qrBase64: 'data:image/png;base64,fake' };
        },
      } as any,
      {} as any,
      {} as any,
      {
        ...makeFindOneGuard(eventos, 'idEvento'),
        find: async () => {
          repoFindCalls.evento += 1;
          return eventos;
        },
      } as any,
      {
        ...makeFindOneGuard(subEventos, 'idSubEvento'),
        find: async () => {
          repoFindCalls.subEvento += 1;
          return subEventos;
        },
      } as any,
      {
        ...makeFindOneGuard(recintos, 'idRecinto'),
        find: async () => {
          repoFindCalls.recinto += 1;
          return recintos;
        },
      } as any,
      {
        ...makeFindOneGuard(asientos, 'idAsiento'),
        find: async () => {
          repoFindCalls.asiento += 1;
          return asientos;
        },
      } as any,
      {
        ...makeFindOneGuard(boletos, 'idBoleto'),
        find: async () => {
          repoFindCalls.boleto += 1;
          return boletos;
        },
        save: async (b: any) => b,
        update: async (criteria: any, partial: any) => {
          batchUpdates.push({ criteria, partial });
          return { affected: 1 };
        },
      } as any,
      { find: async () => reservas } as any,
      {
        ...makeFindOneGuard(fechas, 'idFecha'),
        find: async () => {
          repoFindCalls.fecha += 1;
          return fechas;
        },
      } as any,
      {} as any,
      {
        resolvePublicUrl: (poster: string | null) =>
          poster ? `https://cdn/${poster}` : null,
      } as any,
    );

    const resultado = await service.obtenerMisBoletos(7);

    expect(resultado).toHaveLength(3);
    expect(findOneCalls).toBe(0);
    expect(qrGenerateCalls).toBe(0);
    expect(ponentesQueryCalls).toBe(1);
    expect(repoFindCalls).toEqual({
      boleto: 1,
      subEvento: 1,
      fecha: 1,
      evento: 1,
      recinto: 1,
      asiento: 1,
    });
    expect(batchUpdates).toHaveLength(1);
    expect(resultado.every((b) => b.qrImagenBase64 === null)).toBe(true);

    const futuro = resultado.find((b) => b.idBoleto === 101)!;
    expect(futuro.etiquetaEstado).toBe('Activo');
    expect(futuro.ponentes).toHaveLength(1);
    expect(futuro.posterUrl).toBe('https://cdn/poster1.jpg');

    const expirado = resultado.find((b) => b.idBoleto === 102)!;
    expect(expirado.estadoBoleto).toBe(EstadoBoleto.CANCELADO);
    expect(expirado.etiquetaEstado).toBe('Cancelado');

    const usado = resultado.find((b) => b.idBoleto === 103)!;
    expect(usado.filaAsiento).toBe('B');
    expect(usado.numeroAsiento).toBe(12);
    expect(resultado[0].idBoleto).toBe(101);
  });
});
