"use client";

import { useState, useTransition } from "react";
import { Trash2 } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import {
  Dialog,
  DialogClose,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog";
import { deleteVehicleAction } from "@/features/vehicles/garage-actions";

export function DeleteVehicleDialog({ vehicleId, nickname, onDeleted }: { vehicleId: string; nickname: string; onDeleted?: () => void }) {
  const [open, setOpen] = useState(false);
  const [confirm, setConfirm] = useState("");
  const [pending, startTransition] = useTransition();
  const matches = confirm.trim().toLowerCase() === nickname.trim().toLowerCase();

  function remove() {
    startTransition(async () => {
      const result = await deleteVehicleAction(vehicleId);
      if (result.ok) {
        toast.success(result.message);
        setOpen(false);
        onDeleted?.();
      } else toast.error(result.error);
    });
  }

  return (
    <Dialog
      open={open}
      onOpenChange={(value) => {
        setOpen(value);
        if (!value) setConfirm("");
      }}
    >
      <DialogTrigger render={<Button variant="ghost" className="text-muted-foreground hover:text-primary" />}>
        <Trash2 /> Remover veículo
      </DialogTrigger>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Remover {nickname}?</DialogTitle>
          <DialogDescription>
            Esta ação é permanente. Serão apagados o histórico de quilometragem, manutenções, abastecimentos, despesas, viagens e fotos deste
            veículo.
          </DialogDescription>
        </DialogHeader>
        <label className="space-y-1.5 text-sm">
          <span>
            Para confirmar, digite <b className="text-foreground">{nickname}</b>
          </span>
          <Input value={confirm} onChange={(e) => setConfirm(e.target.value)} autoComplete="off" placeholder={nickname} />
        </label>
        <DialogFooter>
          <DialogClose render={<Button variant="outline" />}>Cancelar</DialogClose>
          <Button variant="destructive" onClick={remove} disabled={!matches || pending}>
            {pending ? "Removendo…" : "Remover definitivamente"}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
