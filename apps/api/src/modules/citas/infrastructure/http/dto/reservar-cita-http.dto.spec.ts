import 'reflect-metadata';
import { plainToInstance } from 'class-transformer';
import { validate } from 'class-validator';
import { describe, expect, it } from 'vitest';
import { ReservarCitaHttpDto } from './reservar-cita-http.dto';

const uuid = '123e4567-e89b-12d3-a456-426614174000';

describe('ReservarCitaHttpDto', () => {
  it('acepta una reserva con fecha ISO y zona horaria', async () => {
    const dto = plainToInstance(ReservarCitaHttpDto, {
      especialistaId: uuid,
      servicioId: uuid,
      pacienteNombre: 'Ana Torres',
      pacienteDocumento: '0912345678',
      pacienteTelefono: '+593991234567',
      pacienteEmail: 'ana@clinica.ec',
      fechaInicio: '2026-12-03T09:30:00-05:00',
      notas: 'Primera consulta',
    });

    await expect(validate(dto)).resolves.toEqual([]);
  });

  it('rechaza identificadores inválidos y una fecha sin zona horaria', async () => {
    const dto = plainToInstance(ReservarCitaHttpDto, {
      especialistaId: 'especialista-1',
      servicioId: 'servicio-1',
      pacienteNombre: 'Ana Torres',
      fechaInicio: '2026-12-03T09:30:00',
    });

    const errores = await validate(dto);
    const porPropiedad = new Map(errores.map((error) => [error.property, error]));

    expect(porPropiedad.has('especialistaId')).toBe(true);
    expect(porPropiedad.has('servicioId')).toBe(true);
    expect(
      Object.values(porPropiedad.get('fechaInicio')?.constraints ?? {}),
    ).toContain(
      'La fecha de inicio debe incluir una zona horaria (Z o un desplazamiento UTC).',
    );
  });
});
