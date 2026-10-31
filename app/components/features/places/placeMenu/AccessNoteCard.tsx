import { getAccessNote } from "@/lib/places/accessNotes";

/** Ficha "cómo ubicarlo" del lugar seleccionado. No renderiza nada si el lugar no tiene nota. */
export default function AccessNoteCard({ identifier }: { identifier: string }) {
  const note = getAccessNote(identifier);
  if (!note) return null;

  return (
    <section
      aria-label="Cómo ubicar este lugar"
      className="space-y-1 rounded-xl border border-primary/30 bg-primary/10 px-3 py-3"
    >
      <h4 className="text-xs font-bold uppercase tracking-wide text-primary">Cómo ubicarlo</h4>
      <p className="text-sm font-medium text-foreground">{note.text}</p>
      {note.entrance ? <p className="text-xs text-muted-foreground">Entrada: {note.entrance}</p> : null}
      {note.elevator ? <p className="text-xs text-muted-foreground">Ascensor: {note.elevator}</p> : null}
    </section>
  );
}
