// ========================================================================
// SISTEMA DE GESTÃO — CAMILA RODRIGUES BEAUTY STUDIO 2.0 (BEAUTY STUDIO OS)
// Component: Sidebar.tsx (Desktop Sticky + Mobile Slide-Over Drawer)
// ========================================================================

import React from 'react';
import { NavLink } from 'react-router-dom';
import { clsx } from 'clsx';
import {
  LayoutDashboard,
  Calendar,
  Users,
  FileSpreadsheet,
  Sparkles,
  Package,
  Calculator,
  Crown,
  GraduationCap,
  DollarSign,
  BarChart3,
  Settings,
  ShieldCheck,
  ExternalLink,
  Globe,
  X,
} from 'lucide-react';

export interface SidebarProps {
  isMobileOpen?: boolean;
  onCloseMobile?: () => void;
}

const mainNavItems = [
  { name: 'Dashboard', path: '/', icon: LayoutDashboard },
  { name: 'Agenda & Atendimentos', path: '/agenda', icon: Calendar },
  { name: 'Clientes & Visagismo', path: '/clientes', icon: Users },
  { name: 'Ficha Lash & Anamnese', path: '/prontuario', icon: FileSpreadsheet },
  { name: 'Serviços & Procedimentos', path: '/servicos', icon: Sparkles },
  { name: 'Estoque & Insumos', path: '/estoque', icon: Package },
  { name: 'Engenharia de Preços', path: '/precificacao', icon: Calculator },
  { name: 'Clube VIP & Fidelidade', path: '/fidelidade', icon: Crown },
  { name: 'Lash Academy & Cursos', path: '/cursos', icon: GraduationCap },
  { name: 'Financeiro & DRE', path: '/financeiro', icon: DollarSign },
  { name: 'Relatórios Gerenciais', path: '/relatorios', icon: BarChart3 },
  { name: 'Configurações do Studio', path: '/configuracoes', icon: Settings },
];

export const Sidebar: React.FC<SidebarProps> = ({ isMobileOpen = false, onCloseMobile }) => {
  const renderSidebarContent = (isMobile = false) => (
    <>
      {/* Brand Header */}
      <div className="flex items-center justify-between gap-3 px-5 h-16 border-b border-champagne-300 dark:border-studio-darkBorder bg-white/50 dark:bg-studio-darkCard/50 shrink-0">
        <div className="flex items-center gap-3 overflow-hidden">
          <div className="w-9 h-9 rounded-xl bg-gradient-to-br from-gold-400 via-gold-500 to-gold-700 flex items-center justify-center shadow-lux shrink-0 p-1.5">
            <img src="/monograma_cr.svg" alt="CR Logo" className="w-full h-full object-contain filter brightness-0 invert" />
          </div>
          <div className="overflow-hidden">
            <div className="font-serif font-bold text-sm tracking-tight text-studio-text dark:text-champagne-100 uppercase truncate">
              Camila Rodrigues
            </div>
            <div className="text-[10px] tracking-widest text-gold-600 dark:text-gold-400 font-semibold uppercase">
              Beauty Studio OS 2.0
            </div>
          </div>
        </div>
        {isMobile && onCloseMobile && (
          <button
            onClick={onCloseMobile}
            aria-label="Fechar menu"
            className="p-1.5 rounded-lg text-studio-muted hover:bg-champagne-200 dark:hover:bg-studio-darkBorder"
          >
            <X className="w-5 h-5" />
          </button>
        )}
      </div>

      {/* Navigation List */}
      <nav className="flex-1 px-3 py-3 space-y-1 overflow-y-auto">
        <div className="px-3 pb-1.5 text-[10px] font-bold uppercase tracking-wider text-studio-muted/70 dark:text-champagne-400/60">
          Módulos Operacionais
        </div>
        {mainNavItems.map((item) => {
          const Icon = item.icon;
          return (
            <NavLink
              key={item.path}
              to={item.path}
              end={item.path === '/'}
              onClick={isMobile ? onCloseMobile : undefined}
              className={({ isActive }) =>
                clsx(
                  'flex items-center gap-3 px-3 py-2.5 rounded-xl text-xs font-semibold transition-all duration-200 group',
                  isActive
                    ? 'bg-gradient-to-r from-gold-500 to-gold-600 text-white shadow-lux'
                    : 'text-studio-text/80 dark:text-champagne-200 hover:bg-champagne-200/60 dark:hover:bg-studio-darkBorder/60 hover:text-studio-text dark:hover:text-champagne-100'
                )
              }
            >
              {({ isActive }) => (
                <>
                  <Icon
                    className={clsx(
                      'w-4 h-4 transition-transform group-hover:scale-110 shrink-0',
                      isActive ? 'text-white' : 'text-gold-600 dark:text-gold-400'
                    )}
                  />
                  <span className="truncate">{item.name}</span>
                </>
              )}
            </NavLink>
          );
        })}
      </nav>

      {/* Footer Links & Info */}
      <div className="p-3 m-3 rounded-2xl bg-gradient-to-b from-champagne-200/50 to-champagne-100/50 dark:from-studio-darkBorder/40 dark:to-studio-darkBg/60 border border-champagne-300/80 dark:border-studio-darkBorder text-center space-y-2 shrink-0">
        <div className="flex items-center justify-center gap-1.5 text-[11px] font-bold text-gold-700 dark:text-gold-300">
          <ShieldCheck className="w-3.5 h-3.5" />
          <span>Beauty Studio OS 2.0</span>
        </div>

        <div className="grid grid-cols-2 gap-1.5">
          <a
            href="/agendar"
            target="_blank"
            rel="noreferrer"
            className="inline-flex items-center justify-center gap-1 py-1.5 px-2 rounded-lg text-[10px] font-bold bg-white dark:bg-studio-darkCard text-studio-text dark:text-champagne-200 hover:text-gold-600 border border-champagne-300 dark:border-studio-darkBorder shadow-xs transition-colors"
          >
            <Globe className="w-3 h-3 text-gold-500" />
            <span>Portal /agendar</span>
          </a>

          <a
            href="https://camilarodriguesbeauty.netlify.app/"
            target="_blank"
            rel="noreferrer"
            className="inline-flex items-center justify-center gap-1 py-1.5 px-2 rounded-lg text-[10px] font-bold bg-white dark:bg-studio-darkCard text-studio-text dark:text-champagne-200 hover:text-gold-600 border border-champagne-300 dark:border-studio-darkBorder shadow-xs transition-colors"
          >
            <ExternalLink className="w-3 h-3 text-gold-500" />
            <span>Site Oficial</span>
          </a>
        </div>
      </div>
    </>
  );

  return (
    <>
      {/* Desktop Sticky Sidebar */}
      <aside className="hidden lg:flex flex-col w-64 border-r border-champagne-300 dark:border-studio-darkBorder bg-champagne-50/70 dark:bg-studio-darkCard transition-colors shrink-0 select-none h-screen sticky top-0">
        {renderSidebarContent(false)}
      </aside>

      {/* Mobile & Tablet Slide-Over Drawer */}
      {isMobileOpen && (
        <div className="fixed inset-0 z-50 lg:hidden flex" role="dialog" aria-modal="true">
          <div
            className="fixed inset-0 bg-black/50 backdrop-blur-sm"
            onClick={onCloseMobile}
          />
          <aside className="relative z-10 flex flex-col w-72 max-w-[85vw] h-full bg-champagne-50 dark:bg-studio-darkCard border-r border-champagne-300 dark:border-studio-darkBorder shadow-2xl">
            {renderSidebarContent(true)}
          </aside>
        </div>
      )}
    </>
  );
};
