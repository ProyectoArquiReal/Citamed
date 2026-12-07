import 'reflect-metadata';
import { plainToInstance } from 'class-transformer';
import { validate } from 'class-validator';
import { BadRequestException, ValidationPipe } from '@nestjs/common';
import { describe, expect, it } from 'vitest';
import {
  ActualizarEspecialistaDto,
  ActualizarHorarioEspecialistaDto,
  ActualizarUsuarioAdminDto,
  CrearEspecialistaDto,
  HorarioLaboralDto,
} from './administracion.dto';

describe('ActualizarHorarioEspecialistaDto', () => {
  it.each([
    {
      caso: 'ausente',
      body: {},
      mensaje: 'El horario laboral es obligatorio.',
    },
    {
      caso: 'nulo',
      body: { horarioLaboral: null },
      mensaje: 'El horario laboral debe enviarse como un objeto.',
    },
  ])('rechaza el horario $caso con un mensaje en español', async ({ body, mensaje }) => {
    const dto = plainToInstance(ActualizarHorarioEspecialistaDto, body);
    const errores = await validate(dto);
    const errorHorario = errores.find((error) => error.property === 'horarioLaboral');

    expect(Object.values(errorHorario?.constraints ?? {})).toContain(mensaje);

    const pipe = new ValidationPipe({ transform: true, whitelist: true });
    try {
      await pipe.transform(body, {
        type: 'body',
        metatype: ActualizarHorarioEspecialistaDto,
      });
      throw new Error('Se esperaba una respuesta 400 por validación.');
    } catch (error) {
      expect(error).toBeInstanceOf(BadRequestException);
      expect((error as BadRequestException).getStatus()).toBe(400);
    }
  });

  it('devuelve mensajes en español para días y horas con formato inválido', async () => {
    const dto = plainToInstance(ActualizarHorarioEspecialistaDto, {
      horarioLaboral: {
        dias: ['lunes'],
        inicio: 8,
        fin: false,
      },
    });

    const errores = await validate(dto);
    const mensajes = errores.flatMap((error) =>
      (error.children ?? []).flatMap((hijo) =>
        Object.values(hijo.constraints ?? {}),
      ),
    );

    expect(mensajes).toContain('Cada día laboral debe ser un número entero.');
    expect(mensajes).toContain('La hora de inicio debe enviarse como texto.');
    expect(mensajes).toContain('La hora de fin debe enviarse como texto.');
  });

  it('transforma horarios anidados al crear o actualizar especialistas', () => {
    const horario = { dias: [1, 3, 5], inicio: '08:00', fin: '16:00' };
    const crear = plainToInstance(CrearEspecialistaDto, {
      registroProfesional: 'MSP-001',
      nombreCompleto: 'Dra. Ana Torres',
      especialidad: 'Odontología',
      horarioLaboral: horario,
    });
    const actualizar = plainToInstance(ActualizarEspecialistaDto, {
      horarioLaboral: horario,
    });

    expect(crear.horarioLaboral).toBeInstanceOf(HorarioLaboralDto);
    expect(actualizar.horarioLaboral).toBeInstanceOf(HorarioLaboralDto);
  });

  it('valida la contraseña opcional al editar usuarios', async () => {
    const sinPassword = plainToInstance(ActualizarUsuarioAdminDto, {
      nombreCompleto: 'Ana Torres',
    });
    await expect(validate(sinPassword)).resolves.toHaveLength(0);

    const passwordValida = plainToInstance(ActualizarUsuarioAdminDto, {
      password: 'ClaveValida123',
    });
    await expect(validate(passwordValida)).resolves.toHaveLength(0);

    const passwordCorta = plainToInstance(ActualizarUsuarioAdminDto, {
      password: '123',
    });
    const errores = await validate(passwordCorta);
    expect(errores.some((e) => e.property === 'password')).toBe(true);
  });
});
