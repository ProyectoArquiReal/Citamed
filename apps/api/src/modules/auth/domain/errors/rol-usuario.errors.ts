import { DomainError } from '../../../../shared/domain/domain-error';

export class RolUsuarioDesconocidoError extends DomainError {
  constructor(rol: string) {
    super(`El rol de usuario ${rol} no está reconocido.`);
  }
}
