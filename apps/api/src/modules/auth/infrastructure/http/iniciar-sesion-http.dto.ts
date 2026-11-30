import { IsEmail, IsString, MaxLength, MinLength } from 'class-validator';

export class IniciarSesionHttpDto {
  @IsEmail()
  @MaxLength(150)
  email!: string;

  @IsString()
  @MinLength(6)
  @MaxLength(128)
  password!: string;
}
