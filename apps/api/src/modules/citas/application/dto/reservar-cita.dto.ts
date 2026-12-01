export interface ReservarCitaDto {
  especialistaId: string;
  servicioId: string;
  pacienteNombre: string;
  pacienteDocumento?: string;
  pacienteTelefono?: string;
  pacienteEmail?: string;
  fechaInicio: string;
  notas?: string;
}
