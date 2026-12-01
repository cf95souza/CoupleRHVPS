import React, { useRef, useState, useEffect, useCallback } from 'react';
import { ChevronLeft, ChevronRight } from 'lucide-react';

export interface ScrollableTabItem {
  id: string;
  label: string;
  icon?: React.ElementType;
}

interface ScrollableTabsProps {
  tabs: ScrollableTabItem[];
  activeTab: string;
  onChange: (id: string) => void;
  ariaLabel?: string;
  variant?: 'underline' | 'panel';
}

/**
 * Barra de abas responsiva para Celular, Tablet e Desktop:
 * - Rolagem horizontal suave por toque (touch-pan-x) e mouse
 * - Setas esquerda/direita automáticas com fade nas bordas quando há abas ocultas
 * - Auto-centralização da aba ativa
 * - Nunca causa estouro horizontal da página
 */
export const ScrollableTabs: React.FC<ScrollableTabsProps> = ({
  tabs,
  activeTab,
  onChange,
  ariaLabel = 'Navegação por abas',
  variant = 'underline',
}) => {
  const navRef = useRef<HTMLDivElement | null>(null);
  const activeBtnRef = useRef<HTMLButtonElement | null>(null);
  const [canScrollLeft, setCanScrollLeft] = useState(false);
  const [canScrollRight, setCanScrollRight] = useState(false);

  const updateScrollState = useCallback(() => {
    const el = navRef.current;
    if (!el) return;
    const { scrollLeft, scrollWidth, clientWidth } = el;
    setCanScrollLeft(scrollLeft > 4);
    setCanScrollRight(scrollLeft + clientWidth < scrollWidth - 4);
  }, []);

  useEffect(() => {
    const el = navRef.current;
    if (!el) return;

    updateScrollState();
    el.addEventListener('scroll', updateScrollState, { passive: true });
    window.addEventListener('resize', updateScrollState);

    let ro: ResizeObserver | null = null;
    if (typeof ResizeObserver !== 'undefined') {
      ro = new ResizeObserver(updateScrollState);
      ro.observe(el);
    }

    return () => {
      el.removeEventListener('scroll', updateScrollState);
      window.removeEventListener('resize', updateScrollState);
      ro?.disconnect();
    };
  }, [updateScrollState, tabs.length]);

  useEffect(() => {
    if (activeBtnRef.current) {
      activeBtnRef.current.scrollIntoView({
        behavior: 'smooth',
        inline: 'center',
        block: 'nearest',
      });
    }
    const timer = window.setTimeout(updateScrollState, 250);
    return () => window.clearTimeout(timer);
  }, [activeTab, updateScrollState]);

  const scrollByAmount = (direction: 'left' | 'right') => {
    const el = navRef.current;
    if (!el) return;
    const step = Math.max(180, Math.round(el.clientWidth * 0.65));
    el.scrollBy({
      left: direction === 'left' ? -step : step,
      behavior: 'smooth',
    });
  };

  const isPanel = variant === 'panel';
  const fadeBgLeft = isPanel
    ? 'from-slate-50 via-slate-50/90 to-transparent'
    : 'from-[#f8fafc] via-[#f8fafc]/90 to-transparent';
  const fadeBgRight = isPanel
    ? 'from-slate-50 via-slate-50/90 to-transparent'
    : 'from-[#f8fafc] via-[#f8fafc]/90 to-transparent';

  return (
    <div
      className={`relative w-full max-w-full min-w-0 border-b border-slate-200 ${
        isPanel ? 'bg-slate-50' : ''
      }`}
    >
      {/* Seta Esquerda + Fade */}
      {canScrollLeft && (
        <div
          className={`absolute left-0 top-0 bottom-0 z-10 flex items-center pl-0.5 pr-4 bg-gradient-to-r ${fadeBgLeft} pointer-events-none`}
        >
          <button
            type="button"
            onClick={() => scrollByAmount('left')}
            aria-label="Rolar abas para a esquerda"
            className="pointer-events-auto w-7 h-7 rounded-full bg-white border border-slate-200 shadow-sm flex items-center justify-center text-slate-600 hover:text-primary-600 hover:border-primary-200 transition-colors cursor-pointer"
          >
            <ChevronLeft size={16} />
          </button>
        </div>
      )}

      {/* Faixa Rolável de Abas */}
      <nav
        ref={navRef}
        aria-label={ariaLabel}
        style={{ WebkitOverflowScrolling: 'touch' }}
        className={`w-full max-w-full flex items-center overflow-x-auto scroll-smooth scroll-px-10 touch-pan-x pb-1 ${
          isPanel ? 'gap-0' : 'gap-1 sm:gap-2'
        }`}
      >
        {tabs.map((tab) => {
          const Icon = tab.icon;
          const isActive = activeTab === tab.id;
          return (
            <button
              key={tab.id}
              ref={isActive ? activeBtnRef : undefined}
              type="button"
              onClick={() => onChange(tab.id)}
              className={
                isPanel
                  ? `px-4 sm:px-5 py-3 text-xs font-bold border-b-2 flex items-center gap-2 whitespace-nowrap shrink-0 transition-colors cursor-pointer ${
                      isActive
                        ? 'border-primary-600 text-primary-700 bg-white'
                        : 'border-transparent text-slate-600 hover:text-slate-900'
                    }`
                  : `flex items-center gap-2 py-2.5 sm:py-3 px-3 sm:px-4 border-b-2 font-medium text-xs sm:text-sm whitespace-nowrap shrink-0 transition-colors cursor-pointer ${
                      isActive
                        ? 'border-primary-600 text-primary-600 bg-primary-50/60 rounded-t-lg font-semibold'
                        : 'border-transparent text-slate-500 hover:text-slate-800 hover:border-slate-300'
                    }`
              }
            >
              {Icon && (
                <Icon
                  size={16}
                  className={`shrink-0 ${
                    isActive ? 'text-primary-600' : 'text-slate-400'
                  }`}
                />
              )}
              <span>{tab.label}</span>
            </button>
          );
        })}
      </nav>

      {/* Seta Direita + Fade */}
      {canScrollRight && (
        <div
          className={`absolute right-0 top-0 bottom-0 z-10 flex items-center pr-0.5 pl-4 bg-gradient-to-l ${fadeBgRight} pointer-events-none`}
        >
          <button
            type="button"
            onClick={() => scrollByAmount('right')}
            aria-label="Rolar abas para a direita"
            className="pointer-events-auto w-7 h-7 rounded-full bg-white border border-slate-200 shadow-sm flex items-center justify-center text-slate-600 hover:text-primary-600 hover:border-primary-200 transition-colors cursor-pointer"
          >
            <ChevronRight size={16} />
          </button>
        </div>
      )}
    </div>
  );
};
