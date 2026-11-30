export class Especialista {
  constructor(
    readonly id: string,
    readonly registroProfesional: string,
    readonly nombreCompleto: string,
    readonly especialidad: string,
    readonly sillonOCabina: string | null,
    readonly horarioLaboral: Record<string, unknown>,
  ) {}
}
