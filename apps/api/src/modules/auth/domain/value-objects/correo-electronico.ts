export class CorreoElectronico {
  private constructor(readonly value: string) {}

  static from(value: string): CorreoElectronico {
    return new CorreoElectronico(value);
  }

  static paraBusqueda(value: string): CorreoElectronico {
    return new CorreoElectronico(value.trim());
  }
}
