import { describe, expect, it } from 'bun:test';
import { ConflictException } from '@nestjs/common';
import { EstadoBoleto, ModalidadAcceso } from '@eventos/shared';
import { LogisticaService } from './logistica.service';

describe('LogisticaService - registrarEntradaPorQr', () => {
  it('actualiza atómicamente un boleto válido y rechaza con 409 una petición concurrente', async () => {
    let estadoEnBd = EstadoBoleto.VALIDO;

    const dataSourceMock = {
      query: async (sql: string, params?: any[]) => {
        if (sql.includes('FROM "eventoPersonalLogistica"')) {
          return [{ '?column?': 1 }];
        }

        if (sql.includes('FROM boleto b') && sql.includes('WHERE ae."idSubEvento" = $1')) {
          // Simula que dos peticiones concurrentes alcanzan el SELECT inicial cuando aún era VALIDO
          return [
            {
              idBoleto: 77,
              idEstadoBoleto: EstadoBoleto.VALIDO,
              idSubEvento: 5,
              idUsuario: 12,
              idEvento: 2,
              idModalidadAcceso: ModalidadAcceso.QR_GENERAL,
              nombre: 'Ana',
              apellidoPa: 'García',
              apellidoMa: 'López',
              tipoCuenta: 'Usuario Interno',
              esJefeAcademia: false,
              idRol: 2,
            },
          ];
        }

        if (sql.includes('WITH actualizado AS')) {
          const estadoEsperado = params?.[2];
          if (estadoEnBd === estadoEsperado) {
            estadoEnBd = params?.[0];
            return [{ idBoleto: 77 }];
          }
          return [];
        }

        if (sql.includes('FROM "subEvento" se') && sql.includes('WHERE se."idSubEvento" = $1')) {
          return [
            {
              idSubEvento: 5,
              nombreSubEvento: 'Conferencia IA',
              idModalidadAcceso: ModalidadAcceso.QR_GENERAL,
              idEvento: 2,
              nombreEvento: 'Semana Académica',
              idRecinto: 1,
              espacio: 'Auditorio',
              aforoMaximo: 100,
              fecha: '2026-12-05',
              horaInicio: '10:00:00',
              horaFin: '12:00:00',
            },
          ];
        }

        if (sql.includes('FROM "asistenteEvento" ae')) {
          return [
            {
              idBoleto: 77,
              idEstadoBoleto: estadoEnBd,
              fechaGeneracion: '2026-12-01T12:00:00Z',
              idUsuario: 12,
              nombre: 'Ana',
              apellidoPa: 'García',
              apellidoMa: 'López',
              correo: 'ana@ipn.mx',
              tipoCuenta: 'Usuario Interno',
              esJefeAcademia: false,
              filaAsiento: null,
              numeroAsiento: null,
              idRol: 2,
            },
          ];
        }

        return [];
      },
    } as any;

    const storageMock = {
      resolvePublicUrl: (val: string) => val,
    } as any;

    const service = new LogisticaService(dataSourceMock, storageMock);

    const [primera, segunda] = await Promise.allSettled([
      service.registrarEntradaPorQr(99, 5, { tokenQr: 'TOKEN-77' }),
      service.registrarEntradaPorQr(99, 5, { tokenQr: 'TOKEN-77' }),
    ]);

    expect(primera.status).toBe('fulfilled');
    if (primera.status === 'fulfilled') {
      expect(primera.value.asistenteRecienIngresado.nombre).toBe('Ana García López');
      expect(primera.value.asistenteRecienIngresado.ocupacion).toBe('Profesor');
      expect(primera.value.controlAcceso.aforoActual).toBe(1);
    }

    expect(segunda.status).toBe('rejected');
    if (segunda.status === 'rejected') {
      expect(segunda.reason).toBeInstanceOf(ConflictException);
    }
  });
});
