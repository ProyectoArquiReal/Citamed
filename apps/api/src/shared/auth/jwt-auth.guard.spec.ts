import { ExecutionContext, UnauthorizedException } from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import { describe, expect, it, vi } from 'vitest';
import { JwtAuthGuard } from './jwt-auth.guard';

function crearContexto(request: { headers: { authorization?: string }; usuario?: unknown }) {
  return {
    switchToHttp: () => ({ getRequest: () => request }),
  } as unknown as ExecutionContext;
}

describe('JwtAuthGuard', () => {
  it.each([undefined, 'Basic token', 'Bearer'])('rechaza Authorization inválido: %s', async (authorization) => {
    const verifyAsync = vi.fn();
    const guard = new JwtAuthGuard({ verifyAsync } as unknown as JwtService);

    await expect(
      guard.canActivate(crearContexto({ headers: { authorization } })),
    ).rejects.toMatchObject({
      response: {
        code: 'UNAUTHORIZED',
        message: 'Se requiere un token Bearer en el encabezado Authorization.',
      },
    });
    expect(verifyAsync).not.toHaveBeenCalled();
  });

  it('verifica el token y lo coloca en la petición autenticada', async () => {
    const usuario = {
      sub: 'usuario-1',
      consultorioId: 'consultorio-1',
      email: 'ana@clinica.ec',
      rol: 'RECEPCION',
      permisos: ['citas:agendar'],
    };
    const verifyAsync = vi.fn().mockResolvedValue(usuario);
    const guard = new JwtAuthGuard({ verifyAsync } as unknown as JwtService);
    const request = { headers: { authorization: 'Bearer token-valido' } };

    await expect(guard.canActivate(crearContexto(request))).resolves.toBe(true);
    expect(verifyAsync).toHaveBeenCalledWith('token-valido');
    expect(request).toHaveProperty('usuario', usuario);
  });

  it('traduce errores de firma o expiración a Unauthorized', async () => {
    const verifyAsync = vi.fn().mockRejectedValue(new Error('token expirado'));
    const guard = new JwtAuthGuard({ verifyAsync } as unknown as JwtService);

    await expect(
      guard.canActivate(
        crearContexto({ headers: { authorization: 'Bearer token-expirado' } }),
      ),
    ).rejects.toMatchObject({
      response: {
        code: 'INVALID_TOKEN',
        message: 'El token de acceso es inválido o ha expirado.',
      },
    });
  });
});
