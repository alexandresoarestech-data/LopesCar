import type { Metadata } from "next";
import { DrivePanelLoader } from "@/components/navigation/drive-panel-loader";

export const metadata: Metadata = {
  title: "Modo direção",
};

/**
 * Tela cheia com o mapa ao vivo do Waze e um botão para abrir o app Waze.
 * Rota privada: o proxy redireciona para /login quem não estiver logado.
 */
export default function NavegarPage() {
  return <DrivePanelLoader />;
}
