export interface VerificadorContrasena {
  verificar(hash: string, contrasena: string): Promise<boolean>;
  hashear?(contrasena: string): Promise<string>;
}

export const VERIFICADOR_CONTRASENA = Symbol('VERIFICADOR_CONTRASENA');
