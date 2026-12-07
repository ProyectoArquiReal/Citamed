export const PREFIJO_TELEFONO_EC = '+593';

/**
 * Normaliza un número celular ecuatoriano al formato local de hasta 9 dígitos
 * sin prefijo de país (+593 / 593) ni ceros iniciales.
 */
export function normalizarTelefonoEcuadorLocal(valor: string): string {
  let digitos = valor.replace(/\D/g, '');
  if (digitos.startsWith('593')) {
    digitos = digitos.slice(3);
  }
  digitos = digitos.replace(/^0+/, '');
  return digitos.slice(0, 9);
}

/**
 * Valida que el número local tenga exactamente 9 dígitos celulares iniciando en 9.
 */
export function esTelefonoEcuadorValido(digitosLocales: string): boolean {
  return /^9\d{8}$/.test(digitosLocales);
}

/**
 * Convierte un número local (o con prefijo/0 inicial) al formato E.164 `+5939XXXXXXXX`.
 */
export function formatearTelefonoEcuadorE164(digitosLocales: string): string {
  return `${PREFIJO_TELEFONO_EC}${normalizarTelefonoEcuadorLocal(digitosLocales)}`;
}
