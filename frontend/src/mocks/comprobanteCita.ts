import type { CitaResumen } from '../types/agenda';

// Dirección oficial del consultorio alineada con database/seeds/seed.sql.
export const DIRECCION_CONSULTORIO_MOCK = 'Av. Amazonas N34-120 y República, Quito';

export const CITA_COMPROBANTE_MOCK: Pick<
  CitaResumen,
  'codigo' | 'fechaInicio' | 'pacienteTelefono' | 'especialista'
> = {
  codigo: 'CITA-001',
  fechaInicio: '2026-11-30T09:30:00-05:00',
  pacienteTelefono: '+593987654321',
  especialista: {
    id: 'esp-002',
    nombreCompleto: 'Dra. Valeria Paredes',
  },
};
