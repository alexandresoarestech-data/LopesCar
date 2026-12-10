import { ImageResponse } from "next/og";
import { sharkCarSvg } from "@/components/brand/shark-car-art";

export const size = { width: 180, height: 180 };
export const contentType = "image/png";

/** Ícone da tela inicial (iOS): o carro-tubarão sobre fundo escuro com brilho vermelho. */
export default function AppleIcon() {
  const src = `data:image/svg+xml;base64,${Buffer.from(sharkCarSvg("ai")).toString("base64")}`;
  return new ImageResponse(
    (
      <div
        style={{
          width: "100%",
          height: "100%",
          display: "flex",
          alignItems: "center",
          justifyContent: "center",
          background: "radial-gradient(circle at 50% 35%, #2a0a0d 0%, #101012 55%, #080808 100%)",
        }}
      >
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src={src} width={150} height={150} alt="" />
      </div>
    ),
    size,
  );
}
