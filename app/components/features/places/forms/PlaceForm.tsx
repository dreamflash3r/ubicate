"use client";

import { use, useEffect, useState } from "react";

import { useMapPicking } from "@/app/context/mapPickingCtx";
import { pinsContext } from "@/app/context/pinsCtx";
import { usePlaceForm } from "@/app/hooks/usePlaceForm";
import { PointFeature } from "@/lib/types";
import { cleanPlaceForm, type PlaceFormErrors } from "@/lib/validation/placeForm";

import * as Icons from "../../../ui/icons/icons";

import { CategoriesField } from "./categoriesField";
import { DescriptionField } from "./descriptionField";
import { FloorsField } from "./floorsField";
import { PlaceNameField } from "./placeNameField";
import { SubmitButton } from "./submitButton";

interface PlaceFormData {
  name: string;
  information: string;
  categories: string[];
  floors: (number | "")[];
  identifier?: string;
}

interface CreatePlace {
  data: Omit<PlaceFormData, "identifier">;
  points: Array<PointFeature>;
  identifier?: string;
}

export default function PlaceForm({
  onClose,
  defaultData = {
    name: "",
    information: "",
    categories: [""],
    floors: [],
  },
  method = "POST",
  submitButtonText = "Crear Ubicación",
  title = "¡Nueva Ubicación!",
}: {
  onClose?: () => void;
  defaultData?: PlaceFormData;
  method?: "POST" | "PUT";
  submitButtonText?: string;
  title?: string;
}) {
  const { pins } = use(pinsContext);
  const { setPlaceFormOpen } = useMapPicking();

  const { data, setData, placeMutation, isLoading } = usePlaceForm(method, defaultData, onClose);

  useEffect(() => {
    setPlaceFormOpen(true);
    return () => setPlaceFormOpen(false);
  }, [setPlaceFormOpen]);

  const [errors, setErrors] = useState<PlaceFormErrors>({});

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();

    // Un lugar de un solo punto necesita piso (lo exige el servidor); un polígono no.
    const cleaned = cleanPlaceForm(data, { requireFloor: pins.length === 1 });
    setErrors(cleaned.errors);
    if (!cleaned.ok) return;
    // El formulario muestra lo que realmente se envía (sin pisos ni categorías repetidos o vacíos).
    setData(cleaned.data);

    const body: CreatePlace = {
      data: cleaned.data,
      points: pins,
      identifier: defaultData?.identifier ?? "AGUAPIRAÑAJAMASNUNCAEXISTIR-123456",
    };

    placeMutation.mutate(body);
  };

  useEffect(() => {
    if (method === "POST" && pins.length === 1) {
      setData((prev) => ({
        ...prev,
        floors: [1],
      }));
    }
    // Depende SOLO de isPicking: la geometría se guarda al salir del modo edición. Con `pins.length` en las
    // deps se reescribiría el formulario en cada vértice. Ver modo_edicion.md.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  return (
    <>
      <form className="space-y-4 text-md px-3 py-5" onSubmit={handleSubmit}>
        <button
          onClick={() => onClose?.()}
          className="flex h-8 w-8 items-center text-background justify-center cursor-pointer rounded-full bg-primary text-primary-foreground transition hover:bg-secondary hover:text-secondary-foreground focus:outline-none focus:ring-2 focus:ring-primary focus:ring-offset-2"
          aria-label="Cerrar menú"
        >
          <Icons.Close className="h-4 w-4 fill-background" />
        </button>
        <h1 className="text-2xl font-bold text-center text-foreground">{title}</h1>

        <PlaceNameField
          value={data.name}
          onChange={(value) => setData((prev) => ({ ...prev, name: value }))}
          disabled={isLoading}
          error={errors.name}
        />

        <CategoriesField
          categories={data.categories}
          onChange={(value) => setData((prev) => ({ ...prev, categories: value }))}
          disabled={isLoading}
          error={errors.categories}
        />

        <FloorsField
          floors={data.floors}
          onChange={(value) => setData((prev) => ({ ...prev, floors: value }))}
          disabled={isLoading}
          error={errors.floors}
        />

        <DescriptionField
          value={data.information}
          onChange={(value) => setData((prev) => ({ ...prev, information: value }))}
          disabled={isLoading}
        />

        <SubmitButton fallback="Procesando..." variant="primary">
          {submitButtonText}
        </SubmitButton>
      </form>
    </>
  );
}
