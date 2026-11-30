import type { Especialista, Servicio } from '../types/agenda';

export const SERVICIOS_MOCK: Servicio[] = [
  {
    id: 'srv-001',
    codigo: 'SRV-001',
    nombre: 'Valoración Odontológica Inicial',
    descripcion: 'Evaluación diagnóstica integral y plan de tratamiento personalizado.',
    duracionMinutos: 30,
    tipo: 'VALORACION',
    precioBase: 25.0,
    requiereInsumos: false,
  },
  {
    id: 'srv-002',
    codigo: 'SRV-002',
    nombre: 'Profilaxis y Limpieza Dental',
    descripcion: 'Limpieza ultrasónica y pulido clínico preventivo.',
    duracionMinutos: 45,
    tipo: 'PROCEDIMIENTO',
    precioBase: 40.0,
    requiereInsumos: true,
  },
  {
    id: 'srv-003',
    codigo: 'SRV-003',
    nombre: 'Restauración Estética Simple',
    descripcion: 'Obturación con resina fotopolimerizable en pieza dental.',
    duracionMinutos: 60,
    tipo: 'PROCEDIMIENTO',
    precioBase: 55.0,
    requiereInsumos: true,
  },
];

export const ESPECIALISTAS_MOCK: Especialista[] = [
  {
    id: 'esp-001',
    nombreCompleto: 'Dr. Carlos Mendoza',
    especialidad: 'Odontología General',
    horarioLaboral: { dias: [1, 2, 3, 4, 5], inicio: '08:30', fin: '17:30' },
  },
  {
    id: 'esp-002',
    nombreCompleto: 'Dra. Valeria Paredes',
    especialidad: 'Rehabilitación Oral',
    horarioLaboral: { dias: [1, 2, 3, 4, 5, 6], inicio: '09:00', fin: '18:30' },
  },
];

export const FRANJAS_HORARIAS_MOCK: string[] = [
  '08:30',
  '09:30',
  '10:30',
  '11:30',
  '14:30',
  '15:30',
  '16:30',
];