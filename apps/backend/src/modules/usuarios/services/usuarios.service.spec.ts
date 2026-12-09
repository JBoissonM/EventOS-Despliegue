import { describe, expect, it } from 'bun:test';
import { TipoCuentaUsuario } from '@eventos/shared';
import { UsuariosService } from './usuarios.service';

describe('UsuariosService - Notificación por cambio de estatus de cuenta', () => {
  it('envía correo formal al usuario cuando su cuenta es deshabilitada y revoca su sesión activa', async () => {
    const correos: any[] = [];
    const usuarioMock = {
      idUsuario: 20,
      nombre: 'Laura',
      apellidoPa: 'Sánchez',
      apellidoMa: 'Díaz',
      correo: 'laura.sanchez@alumno.ipn.mx',
      tipoCuenta: TipoCuentaUsuario.ASISTENTE,
      estatus: true,
      jtiSesionActiva: 'jti-activo-123',
      intentosFallidos: 0,
      bloqueadoHasta: null,
    };

    const service = new UsuariosService(
      {
        findOne: async () => usuarioMock,
        save: async (u: any) => u,
      } as any,
      {} as any,
      {} as any,
      {} as any,
      {
        enviarNotificacionCambioEstatusCuenta: async (payload: any) => {
          correos.push(payload);
        },
      } as any,
      {} as any,
    );

    const res = await service.cambiarEstatusCuenta(20, 1, false);
    await Promise.resolve();

    expect(res.estatus).toBe(false);
    expect(usuarioMock.jtiSesionActiva).toBeNull();
    expect(correos).toHaveLength(1);
    expect(correos[0]).toEqual({
      destinatario: 'laura.sanchez@alumno.ipn.mx',
      nombreDestinatario: 'Laura Sánchez Díaz',
      habilitada: false,
    });
  });

  it('envía correo formal al reactivar la cuenta y no duplica envío si el estatus no cambia', async () => {
    const correos: any[] = [];
    const usuarioMock = {
      idUsuario: 21,
      nombre: 'Diego',
      apellidoPa: 'Martínez',
      apellidoMa: null,
      correo: 'diego@alumno.ipn.mx',
      tipoCuenta: TipoCuentaUsuario.ASISTENTE,
      estatus: false,
      jtiSesionActiva: null,
      intentosFallidos: 5,
      bloqueadoHasta: new Date(),
    };

    const service = new UsuariosService(
      {
        findOne: async () => usuarioMock,
        save: async (u: any) => u,
      } as any,
      {} as any,
      {} as any,
      {} as any,
      {
        enviarNotificacionCambioEstatusCuenta: async (payload: any) => {
          correos.push(payload);
        },
      } as any,
      {} as any,
    );

    await service.cambiarEstatusCuenta(21, 1, true);
    await service.cambiarEstatusCuenta(21, 1, true);
    await Promise.resolve();

    expect(usuarioMock.estatus).toBe(true);
    expect(usuarioMock.intentosFallidos).toBe(0);
    expect(usuarioMock.bloqueadoHasta).toBeNull();
    expect(correos).toHaveLength(1);
    expect(correos[0]).toEqual({
      destinatario: 'diego@alumno.ipn.mx',
      nombreDestinatario: 'Diego Martínez',
      habilitada: true,
    });
  });
});
