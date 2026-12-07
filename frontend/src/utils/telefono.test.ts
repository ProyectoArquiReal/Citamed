import { describe, expect, it } from 'vitest';
import {
  esTelefonoEcuadorValido,
  formatearTelefonoEcuadorE164,
  normalizarTelefonoEcuadorLocal,
  PREFIJO_TELEFONO_EC,
} from './telefono';

describe('telefono Ecuador (+593)', () => {
  it('conserva los 9 dígitos locales válidos y formatea a E.164', () => {
    const local = normalizarTelefonoEcuadorLocal('987654321');
    expect(local).toBe('987654321');
    expect(esTelefonoEcuadorValido(local)).toBe(true);
    expect(formatearTelefonoEcuadorE164(local)).toBe(`${PREFIJO_TELEFONO_EC}987654321`);
  });

  it('retira el 0 inicial si el usuario ingresa 09XXXXXXXX', () => {
    const local = normalizarTelefonoEcuadorLocal('0987654321');
    expect(local).toBe('987654321');
    expect(esTelefonoEcuadorValido(local)).toBe(true);
    expect(formatearTelefonoEcuadorE164(local)).toBe('+593987654321');
  });

  it('limpia prefijo +593, 5930, espacios y guiones pegados', () => {
    expect(normalizarTelefonoEcuadorLocal('+593 98-765-4321')).toBe('987654321');
    expect(normalizarTelefonoEcuadorLocal('+5930987654321')).toBe('987654321');
  });

  it('recorta a un máximo de 9 dígitos', () => {
    expect(normalizarTelefonoEcuadorLocal('98765432199')).toBe('987654321');
  });

  it('rechaza números vacíos, cortos, con letras o que no inicien en 9', () => {
    expect(esTelefonoEcuadorValido('')).toBe(false);
    expect(esTelefonoEcuadorValido('98765432')).toBe(false);
    expect(esTelefonoEcuadorValido('812345678')).toBe(false);
    expect(normalizarTelefonoEcuadorLocal('abc')).toBe('');
    expect(esTelefonoEcuadorValido(normalizarTelefonoEcuadorLocal('abc'))).toBe(false);
  });
});
