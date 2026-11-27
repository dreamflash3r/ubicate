import { useState } from "react";

import MarkDownComponent from "@/app/components/ui/markDown";

interface DescriptionFieldProps {
  value: string;
  onChange: (value: string) => void;
  disabled: boolean;
  hint?: string;
  showPreview?: boolean;
}

export function DescriptionField({
  value,
  onChange,
  disabled,
  hint = "¡Cuéntanos más sobre esta ubicación!",
  showPreview = true,
}: DescriptionFieldProps) {
  const [isPreviewMode, setIsPreviewMode] = useState(false);

  return (
    <div className="space-y-4">
      <label className="flex items-center justify-center text-md font-medium text-foreground" htmlFor="information">
        Descripción (Opcional)
      </label>
      <p className="text-xs text-foreground/80 text-center italic">
        {hint}
        {showPreview ? (
          <>
            <br />- Soporta markdown -
          </>
        ) : null}
      </p>

      <textarea
        id="information"
        value={value}
        onChange={(e) => onChange(e.target.value)}
        className="w-full field-sizing-content text-sm resize-none min-h-20 p-2 rounded-lg border border-border bg-input text-foreground focus:ring-primary focus:outline-hidden focus:ring-2 disabled:opacity-50 disabled:cursor-not-allowed"
        placeholder="Puedes usar Markdown aquí..."
        rows={4}
        maxLength={2500}
        disabled={disabled}
      />

      {/* "Descripción" es solo el rótulo del campo (ya no es una pestaña). La vista previa es un botón que
          se enciende y apaga, y muestra el resultado debajo del texto sin esconderlo. */}
      {showPreview ? (
        <>
          <button
            type="button"
            aria-pressed={isPreviewMode}
            onClick={() => setIsPreviewMode((prev) => !prev)}
            disabled={disabled}
            className={`px-3 py-1 rounded-md text-sm disabled:opacity-50 disabled:cursor-not-allowed ${
              isPreviewMode
                ? "bg-primary text-primary-foreground"
                : "bg-transparent border border-border text-foreground hover:bg-accent/10"
            }`}
          >
            {isPreviewMode ? "Ocultar vista previa" : "Vista previa"}
          </button>
          {isPreviewMode ? (
            <div className="bg-secondary rounded-md p-4 min-h-20" aria-live="polite">
              {value.trim() ? (
                <MarkDownComponent>{value}</MarkDownComponent>
              ) : (
                <p className="text-xs italic text-muted-foreground">Aún no escribes nada.</p>
              )}
            </div>
          ) : null}
        </>
      ) : null}
    </div>
  );
}
