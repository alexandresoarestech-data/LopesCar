/**
 * Arte original do logo "carro-tubarão" (estilo emoji: volumes com gradiente,
 * brilho e sombra suave). Um único SVG compartilhado pelo componente React,
 * pelo favicon e pelo ícone do app — `p` prefixa os ids dos gradientes para
 * permitir várias instâncias na mesma página.
 */
export function sharkCarSvg(p = "gc"): string {
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="5 9 118 118" role="img" aria-label="Garage Control">
  <defs>
    <linearGradient id="${p}-body" x1="0" y1="0" x2="0" y2="1">
      <stop offset="0" stop-color="#8FD0F7"/>
      <stop offset=".55" stop-color="#4A9AD6"/>
      <stop offset="1" stop-color="#2A69A6"/>
    </linearGradient>
    <linearGradient id="${p}-fin" x1="0" y1="0" x2="1" y2="1">
      <stop offset="0" stop-color="#7CC2EE"/>
      <stop offset="1" stop-color="#2F73B0"/>
    </linearGradient>
    <linearGradient id="${p}-belly" x1="0" y1="0" x2="0" y2="1">
      <stop offset="0" stop-color="#FFFFFF"/>
      <stop offset="1" stop-color="#C9DCEA"/>
    </linearGradient>
    <linearGradient id="${p}-glass" x1="0" y1="0" x2="1" y2="1">
      <stop offset="0" stop-color="#3A5570"/>
      <stop offset="1" stop-color="#0E1823"/>
    </linearGradient>
    <radialGradient id="${p}-tire" cx=".4" cy=".35" r=".75">
      <stop offset="0" stop-color="#4A4A4F"/>
      <stop offset="1" stop-color="#121214"/>
    </radialGradient>
    <radialGradient id="${p}-rim" cx=".35" cy=".3" r=".8">
      <stop offset="0" stop-color="#F4F6F8"/>
      <stop offset="1" stop-color="#8B95A1"/>
    </radialGradient>
    <linearGradient id="${p}-stripe" x1="0" y1="0" x2="1" y2="0">
      <stop offset="0" stop-color="#B91C1C"/>
      <stop offset="1" stop-color="#FF2D3A"/>
    </linearGradient>
  </defs>
  <ellipse cx="64" cy="111" rx="48" ry="6" fill="#000" opacity=".35"/>
  <path d="M77 49 C73 37 64 26 51 18 C55 29 57 39 57 49 Z" fill="url(#${p}-fin)"/>
  <path d="M74 47 C70 38 63 30 55 24" fill="none" stroke="#fff" stroke-width="2.4" stroke-linecap="round" opacity=".45"/>
  <path d="M12 88 C12 76 19 70 30 68 L40 66 C46 52 56 46 68 46 C80 46 88 52 94 64 L108 68 C117 70 121 78 119 88 C118 94 113 97 107 97 L21 97 C15 97 12 93 12 88 Z" fill="url(#${p}-body)"/>
  <path d="M14 85 C34 91 92 91 119 83 C118 92 113 97 107 97 L21 97 C15 97 12.5 92 14 85 Z" fill="url(#${p}-belly)"/>
  <path d="M44 66 C49 56 57 51 66 51 L66 66 Z" fill="url(#${p}-glass)"/>
  <path d="M70 51 C79 51 85 56 89.5 66 L70 66 Z" fill="url(#${p}-glass)"/>
  <path d="M50 62 C53 57 57 54.5 61 54" fill="none" stroke="#fff" stroke-width="2" stroke-linecap="round" opacity=".55"/>
  <path d="M24 73 L112 75" stroke="url(#${p}-stripe)" stroke-width="3.2" stroke-linecap="round"/>
  <path d="M76 77 q3 4 0 8 M81 77 q3 4 0 8 M86 77 q3 4 0 8" fill="none" stroke="#1F5487" stroke-width="2" stroke-linecap="round" opacity=".8"/>
  <path d="M101 80 C107 84 113 84 119 80 C118 87 114 90 108 90 C104 90 101.5 86 101 80 Z" fill="#4A0F16"/>
  <path d="M103 81.6 l2 3.4 l2 -3 l2 3.2 l2 -3 l2 3 l2 -3.1 l2 2.6 l1.6 -2.6" fill="#fff" stroke="#fff" stroke-width=".8" stroke-linejoin="round"/>
  <circle cx="100" cy="70.5" r="5" fill="#fff"/>
  <circle cx="101.2" cy="70.8" r="3" fill="#111"/>
  <circle cx="102.3" cy="69.4" r="1.1" fill="#fff"/>
  <rect x="11.5" y="75" width="5" height="7" rx="2" fill="#E50914"/>
  <path d="M18 77 C21 72 27 69.5 36 68.5" fill="none" stroke="#fff" stroke-width="2.6" stroke-linecap="round" opacity=".5"/>
  <path d="M97 66 C102 67 108 68.5 112 70.5" fill="none" stroke="#fff" stroke-width="2.2" stroke-linecap="round" opacity=".45"/>
  <circle cx="36" cy="97" r="14.5" fill="#173A5E"/>
  <circle cx="92" cy="97" r="14.5" fill="#173A5E"/>
  <circle cx="36" cy="97" r="12" fill="url(#${p}-tire)"/>
  <circle cx="92" cy="97" r="12" fill="url(#${p}-tire)"/>
  <circle cx="36" cy="97" r="6.2" fill="url(#${p}-rim)"/>
  <circle cx="92" cy="97" r="6.2" fill="url(#${p}-rim)"/>
  <path d="M31 95 a6 6 0 0 1 4 -3.6" stroke="#E50914" stroke-width="2" fill="none" stroke-linecap="round"/>
  <path d="M87 95 a6 6 0 0 1 4 -3.6" stroke="#E50914" stroke-width="2" fill="none" stroke-linecap="round"/>
  <circle cx="36" cy="97" r="1.8" fill="#5B6570"/>
  <circle cx="92" cy="97" r="1.8" fill="#5B6570"/>
</svg>`;
}
