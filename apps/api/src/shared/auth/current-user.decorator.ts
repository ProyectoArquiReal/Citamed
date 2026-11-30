import { createParamDecorator, ExecutionContext } from '@nestjs/common';
import { DatosUsuarioAutenticado } from './auth.types';

export const CurrentUser = createParamDecorator(
  (_data: unknown, context: ExecutionContext): DatosUsuarioAutenticado => {
    const request = context
      .switchToHttp()
      .getRequest<{ usuario: DatosUsuarioAutenticado }>();
    return request.usuario;
  },
);
