import { Injectable } from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import { DatosTokenUsuario } from '../../domain/entities/usuario';
import { EmisorToken } from '../../application/ports/emisor-token';

@Injectable()
export class JwtEmisorToken implements EmisorToken {
  constructor(private readonly jwtService: JwtService) {}

  emitir(datos: DatosTokenUsuario): Promise<string> {
    return this.jwtService.signAsync(datos);
  }
}
