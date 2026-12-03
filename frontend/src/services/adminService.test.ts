import { afterEach, describe, expect, it, vi } from 'vitest';

async function cargarServicio() {
  vi.resetModules();
  vi.stubEnv('VITE_USE_MOCKS', 'false');
  const { api } = await import('./api');
  const service = await import('./adminService');
  return { api, service };
}

describe('adminService', () => {
  afterEach(() => {
    vi.unstubAllEnvs();
    vi.unstubAllGlobals();
  });

  it('actualiza el horario por el endpoint dedicado y envía el contrato esperado', async () => {
    const { api, service } = await cargarServicio();
    const horarioLaboral = { dias: [1, 3, 5], inicio: '09:00', fin: '17:00' };
    const especialista = {
      id: 'especialista-1',
      registroProfesional: 'MSP-OD-10248',
      nombreCompleto: 'Dra. Camila Morales',
      especialidad: 'Odontología general',
      sillonOCabina: 'Sillón 1',
      horarioLaboral,
      activo: true,
    };
    const patch = vi.spyOn(api, 'patch').mockResolvedValue({ data: { data: especialista } } as never);

    await expect(
      service.actualizarHorarioEspecialistaAdmin('id con espacio', horarioLaboral),
    ).resolves.toEqual(especialista);

    expect(patch).toHaveBeenCalledWith(
      '/admin/especialistas/id%20con%20espacio/horario',
      { horarioLaboral },
    );
  });
});
