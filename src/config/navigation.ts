import {
  Bell,
  BarChart3,
  Bot,
  Car,
  Droplet,
  FileText,
  Fuel,
  Gauge,
  Heart,
  LayoutDashboard,
  MapPin,
  Navigation,
  Route,
  Settings,
  Wallet,
  Wrench,
  type LucideIcon,
} from "lucide-react";

export interface NavItem {
  href: string;
  label: string;
  icon: LucideIcon;
}

export const NAV_ITEMS: NavItem[] = [
  { href: "/dashboard", label: "Dashboard", icon: LayoutDashboard },
  { href: "/navegar", label: "Navegar", icon: Navigation },
  { href: "/garagem", label: "Minha garagem", icon: Car },
  { href: "/quilometragem", label: "Quilometragem", icon: Gauge },
  { href: "/manutencao", label: "Manutenção", icon: Wrench },
  { href: "/oleo", label: "Óleos e fluidos", icon: Droplet },
  { href: "/abastecimentos", label: "Abastecimentos", icon: Fuel },
  { href: "/financeiro", label: "Financeiro", icon: Wallet },
  { href: "/desejos", label: "Lista de desejos", icon: Heart },
  { href: "/locais", label: "Autopeças e oficinas", icon: MapPin },
  { href: "/viagens", label: "Viagens", icon: Route },
  { href: "/documentos", label: "Documentos", icon: FileText },
  { href: "/alertas", label: "Alertas", icon: Bell },
  { href: "/relatorios", label: "Relatórios", icon: BarChart3 },
  { href: "/assistente", label: "Garage AI", icon: Bot },
  { href: "/configuracoes", label: "Configurações", icon: Settings },
];

export const MOBILE_PRIMARY: NavItem[] = [
  { href: "/dashboard", label: "Início", icon: LayoutDashboard },
  { href: "/garagem", label: "Garagem", icon: Car },
  { href: "/navegar", label: "Navegar", icon: Navigation },
  { href: "/manutencao", label: "Manutenção", icon: Wrench },
  { href: "/desejos", label: "Desejos", icon: Heart },
];
