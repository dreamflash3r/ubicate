// Escalera dibujada en SVG a propósito: los Material Symbols dependen de una fuente que se descarga de
// Google, y sin red (la app funciona offline) se verían como la palabra "stairs".
export default function StairsIcon({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 24 24" fill="currentColor" className={className} aria-hidden="true" focusable="false">
      <path d="M3 21v-4h4v-4h4V9h4V5h6v2h-4v4h-4v4H9v4H5v2z" />
    </svg>
  );
}
