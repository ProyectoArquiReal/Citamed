export interface VerificadorContrasena {
  verificar(hash: string, contrasena: string): Promise<boolean>;
}

export const VERIFICADOR_CONTRASENA = Symbol('VERIFICADOR_CONTRASENA');
