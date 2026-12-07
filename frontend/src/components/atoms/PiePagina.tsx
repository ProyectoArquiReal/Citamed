import { APP_FOOTER_TEXT } from '../../constants/version';

/**
 * Pie de página global visible en todas las vistas de Citamed.
 */
export default function PiePagina() {
  return (
    <footer className="border-t border-[var(--borde-sutil)] px-4 py-2.5 text-center text-[11px] text-[var(--color-tinta-tenue)]">
      {APP_FOOTER_TEXT}
    </footer>
  );
}
