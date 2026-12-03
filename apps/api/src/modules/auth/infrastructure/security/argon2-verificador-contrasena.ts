import { Injectable } from '@nestjs/common';
import * as argon2 from 'argon2';
import { VerificadorContrasena } from '../../application/ports/verificador-contrasena';

@Injectable()
export class Argon2VerificadorContrasena implements VerificadorContrasena {
  async verificar(hash: string, contrasena: string): Promise<boolean> {
    try {
      return await argon2.verify(hash, contrasena);
    } catch {
      return false;
    }
  }

  /**
   * Genera un hash Argon2id seguro para altas y registro de usuarios.
   */
  async hashear(contrasena: string): Promise<string> {
    return argon2.hash(contrasena, { type: argon2.argon2id });
  }
}
