"use client";

import { useRef, useState, useTransition } from "react";
import { Camera, Loader2, Trash2 } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { getBrowserSupabase } from "@/lib/supabase/client";
import { removeCoverPhotoAction, setCoverPhotoAction } from "@/features/vehicles/garage-actions";

const MAX_INPUT_BYTES = 15 * 1024 * 1024;
const MAX_SIDE = 1600;

/** Reduz a imagem no navegador e converte para WebP (fotos de celular ficam leves). */
async function compressImage(file: File): Promise<Blob> {
  const bitmap = await createImageBitmap(file);
  const scale = Math.min(1, MAX_SIDE / Math.max(bitmap.width, bitmap.height));
  const canvas = document.createElement("canvas");
  canvas.width = Math.round(bitmap.width * scale);
  canvas.height = Math.round(bitmap.height * scale);
  const ctx = canvas.getContext("2d");
  if (!ctx) throw new Error("canvas");
  ctx.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
  bitmap.close();
  const blob = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, "image/webp", 0.85));
  if (!blob) throw new Error("encode");
  return blob;
}

export function CoverUploader({
  userId,
  vehicleId,
  hasCover,
  onPreview,
}: {
  userId: string;
  vehicleId: string;
  hasCover: boolean;
  onPreview: (url: string | null) => void;
}) {
  const input = useRef<HTMLInputElement>(null);
  const [busy, setBusy] = useState(false);
  const [pending, startTransition] = useTransition();

  async function handleFile(file: File | undefined) {
    if (!file) return;
    if (!file.type.startsWith("image/")) return toast.error("Escolha uma imagem (JPG, PNG, WebP ou HEIC).");
    if (file.size > MAX_INPUT_BYTES) return toast.error("Imagem muito grande (máximo 15 MB).");
    setBusy(true);
    const localUrl = URL.createObjectURL(file);
    onPreview(localUrl);
    try {
      const blob = await compressImage(file);
      const path = `${userId}/${vehicleId}/cover-${crypto.randomUUID()}.webp`;
      const { error } = await getBrowserSupabase()
        .storage.from("vehicle-photos")
        .upload(path, blob, { contentType: "image/webp", upsert: false });
      if (error) throw error;
      const result = await setCoverPhotoAction(vehicleId, path);
      if (!result.ok) throw new Error(result.error);
      toast.success("Foto de capa atualizada!");
    } catch (error) {
      onPreview(null);
      const message = error instanceof Error && error.message.length < 120 ? error.message : "";
      toast.error(message.includes("canvas") || message.includes("encode") || !message ? "Não foi possível processar esta imagem." : message);
    } finally {
      setBusy(false);
      if (input.current) input.current.value = "";
    }
  }

  function remove() {
    startTransition(async () => {
      const result = await removeCoverPhotoAction(vehicleId);
      if (result.ok) {
        onPreview(null);
        toast.success(result.message);
      } else toast.error(result.error);
    });
  }

  return (
    <div className="flex gap-2">
      <input ref={input} type="file" accept="image/*" className="hidden" onChange={(e) => handleFile(e.target.files?.[0])} />
      <Button
        type="button"
        size="sm"
        variant="secondary"
        className="bg-black/55 text-white backdrop-blur hover:bg-black/70"
        onClick={() => input.current?.click()}
        disabled={busy || pending}
      >
        {busy ? <Loader2 className="animate-spin" /> : <Camera />}
        {busy ? "Enviando…" : hasCover ? "Trocar capa" : "Adicionar capa"}
      </Button>
      {hasCover && (
        <Button
          type="button"
          size="icon-sm"
          variant="secondary"
          className="bg-black/55 text-white backdrop-blur hover:bg-black/70"
          onClick={remove}
          disabled={busy || pending}
          aria-label="Remover foto de capa"
        >
          <Trash2 />
        </Button>
      )}
    </div>
  );
}
