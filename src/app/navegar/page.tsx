import type { Metadata } from "next";
import { DrivePanelLoader } from "@/components/navigation/drive-panel-loader";

export const metadata: Metadata = {
  title: "Modo direção",
};

/**
 * Tela cheia estilo central multimídia: mapa do Waze ao vivo, velocímetro GPS,
 * radares fixos (OpenStreetMap) com alerta sonoro e botão Navegar que abre o Waze.
 * Rota privada: o proxy redireciona para /login quem não estiver logado.
 */
export default function NavegarPage() {
  return <DrivePanelLoader />;
}
