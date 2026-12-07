import { afterEach, describe, expect, it, vi } from 'vitest';
import {
  construirGrillaCalendarioMes,
  descargarCsvCitas,
  generarCsvCitas,
  listarSemanasDelAnio,
  obtenerRangoAnio,
  obtenerRangoMes,
  obtenerRangoSemanaIso,
  obtenerSemanaIso,
} from './periodos';
import type { CitaResumen } from '../types/agenda';

afterEach(() => {
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

describe('periodos y calendario', () => {
  it('calcula correctamente la semana ISO y su rango lunes..domingo', () => {
    const iso = obtenerSemanaIso('2026-12-01');
    expect(iso.anio).toBe(2026);
    expect(iso.semana).toBe(49);

    const rango = obtenerRangoSemanaIso(2026, 49);
    expect(rango).toEqual({ desde: '2026-11-30', hasta: '2026-12-06' });
  });

  it('lista todas las semanas ISO del año y rangos de mes/año', () => {
    const semanas = listarSemanasDelAnio(2026);
    expect(semanas.length).toBeGreaterThanOrEqual(52);
    expect(obtenerRangoMes(2026, 2)).toEqual({ desde: '2026-02-01', hasta: '2026-02-28' });
    expect(obtenerRangoAnio(2026)).toEqual({ desde: '2026-01-01', hasta: '2026-12-31' });
  });

  it('construye siempre una grilla mensual de 42 celdas iniciando en lunes', () => {
    const celdas = construirGrillaCalendarioMes(2026, 12);
    expect(celdas).toHaveLength(42);
    expect(celdas[0].diaSemana).toBe(1); // Lunes
    expect(celdas.some((c) => c.fecha === '2026-12-01' && c.enMesActual)).toBe(true);
    expect(celdas.some((c) => c.fecha === '2026-12-31' && c.enMesActual)).toBe(true);
  });

  it('genera CSV con BOM UTF-8 y escape de comas', () => {
    const citas: CitaResumen[] = [
      {
        id: 'c-1',
        codigo: 'CITA-001',
        fechaInicio: '2026-12-01T09:00:00-05:00',
        fechaFin: '2026-12-01T09:30:00-05:00',
        pacienteNombre: 'Pérez, Ana',
        pacienteTelefono: '+593999111222',
        pacienteDocumento: '1712345678',
        estado: 'RESERVADA',
        servicio: { id: 's-1', nombre: 'Valoración', tipo: 'VALORACION' },
        especialista: { id: 'e-1', nombreCompleto: 'Dra. Camila Morales' },
      },
    ];
    const csv = generarCsvCitas(citas);
    expect(csv.startsWith('\uFEFF')).toBe(true);
    expect(csv).toContain('"Pérez, Ana"');
    expect(csv).toContain('CITA-001');
  });

  it('maneja fin de año ISO, etiquetas localizadas, campos opcionales y caracteres CSV', () => {
    expect(obtenerSemanaIso('2021-01-01')).toEqual({ anio: 2020, semana: 53 });
    expect(listarSemanasDelAnio(2020)).toHaveLength(53);
    expect(obtenerRangoMes(2024, 2).hasta).toBe('2024-02-29');

    const cita = {
      id: 'c-2',
      codigo: 'CITA-002',
      fechaInicio: '2026-12-01T09:00:00-05:00',
      fechaFin: '2026-12-01T09:30:00-05:00',
      pacienteNombre: 'Pérez, "Ana"\nAndrade',
      pacienteTelefono: null,
      pacienteDocumento: null,
      estado: 'ESTADO_NUEVO',
      servicio: { id: 's-1', nombre: 'Valoración', tipo: 'VALORACION' },
      especialista: { id: 'e-1', nombreCompleto: 'Dra. Camila Morales' },
    } as unknown as CitaResumen;
    const csv = generarCsvCitas([cita]);

    expect(csv).toContain('"Pérez, ""Ana""\nAndrade"');
    expect(csv).toContain(',,,Valoración,VALORACION,Dra. Camila Morales,ESTADO_NUEVO');
  });

  it('descarga el archivo CSV y libera el recurso temporal', () => {
    const createObjectURL = vi.fn(() => 'blob:citamed');
    const revokeObjectURL = vi.fn();
    vi.stubGlobal('URL', { createObjectURL, revokeObjectURL });
    const click = vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(() => {});
    const appendChild = vi.spyOn(document.body, 'appendChild');
    const removeChild = vi.spyOn(document.body, 'removeChild');

    descargarCsvCitas([], 'agenda-prueba');

    expect(createObjectURL).toHaveBeenCalledOnce();
    expect(click).toHaveBeenCalledOnce();
    expect(appendChild).toHaveBeenCalledOnce();
    expect(removeChild).toHaveBeenCalledOnce();
    expect(revokeObjectURL).toHaveBeenCalledWith('blob:citamed');
  });
});
