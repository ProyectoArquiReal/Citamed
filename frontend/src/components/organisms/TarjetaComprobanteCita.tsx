import type { CitaResumen } from '../../types/agenda';

type TarjetaComprobanteCitaProps = {
  cita: Pick<CitaResumen, 'codigo' | 'fechaInicio' | 'pacienteTelefono' | 'especialista'>;
  direccionConsultorio: string;
};

export const DIRECCION_CONSULTORIO_MOCK = 'Dirección de prueba, Quito, Ecuador';

export const CITA_COMPROBANTE_MOCK: TarjetaComprobanteCitaProps['cita'] = {
  codigo: 'CITA-001',
  fechaInicio: '2026-11-30T09:30:00-05:00',
  pacienteTelefono: '+593987654321',
  especialista: {
    id: 'esp-002',
    nombreCompleto: 'Dra. Valeria Paredes',
  },
};

export default function TarjetaComprobanteCita({
  cita,
  direccionConsultorio,
}: TarjetaComprobanteCitaProps) {
  const fechaCita = new Date(cita.fechaInicio);
  const fecha = new Intl.DateTimeFormat('es-EC', {
    dateStyle: 'long',
    timeZone: 'America/Guayaquil',
  }).format(fechaCita);
  const hora = new Intl.DateTimeFormat('es-EC', {
    hour: '2-digit',
    minute: '2-digit',
    timeZone: 'America/Guayaquil',
  }).format(fechaCita);
  const telefonoWhatsApp = cita.pacienteTelefono.replace(/\D/g, '');
  const mensaje = [
    'Hola, estos son los datos de tu cita:',
    `Código: ${cita.codigo}`,
    `Fecha: ${fecha}`,
    `Hora: ${hora}`,
    `Especialista: ${cita.especialista.nombreCompleto}`,
    `Dirección: ${direccionConsultorio}`,
  ].join('\n');
  const enlaceWhatsApp = `https://wa.me/${telefonoWhatsApp}?text=${encodeURIComponent(mensaje)}`;

  return (
    <section
      aria-labelledby="comprobante-cita-titulo"
      className="mx-auto max-w-2xl rounded-xl border border-emerald-200 bg-emerald-50/60 p-6 shadow-sm"
    >
      <p className="text-xs font-semibold uppercase tracking-wide text-emerald-700">
        Comprobante de cita
      </p>
      <h2
        id="comprobante-cita-titulo"
        className="mt-1 text-xl font-bold text-slate-900"
      >
        {cita.codigo}
      </h2>

      <dl className="mt-4 grid grid-cols-1 gap-3 rounded-lg bg-white p-4 text-sm sm:grid-cols-2">
        <div>
          <dt className="text-slate-500">Fecha</dt>
          <dd className="font-medium text-slate-900">{fecha}</dd>
        </div>
        <div>
          <dt className="text-slate-500">Hora</dt>
          <dd className="font-medium text-slate-900">{hora}</dd>
        </div>
        <div>
          <dt className="text-slate-500">Especialista</dt>
          <dd className="font-medium text-slate-900">
            {cita.especialista.nombreCompleto}
          </dd>
        </div>
        <div>
          <dt className="text-slate-500">Dirección</dt>
          <dd className="font-medium text-slate-900">{direccionConsultorio}</dd>
        </div>
      </dl>

      <a
        href={enlaceWhatsApp}
        target="_blank"
        rel="noreferrer"
        className="mt-5 inline-flex rounded-lg bg-emerald-600 px-4 py-2 text-sm font-medium text-white hover:bg-emerald-700"
      >
        Enviar comprobante por WhatsApp
      </a>
    </section>
  );
}
