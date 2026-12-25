import React, { useEffect, useRef, useState } from 'react';
import { ExternalLink, Globe, Menu, Search, X } from 'lucide-react';
import { getCopy } from '../i18n/translations';
import { UiLanguage } from '../types/fansub';

export type NavSection = 'home' | 'all';

interface NavbarProps {
  activeSection: NavSection;
  onSelectSection: (section: NavSection) => void;
  searchQuery: string;
  onSearchChange: (q: string) => void;
  uiLang: UiLanguage;
  onToggleUiLang: (lang: UiLanguage) => void;
  prizeForDiceUrl: string;
}

const FAIRY_LIGHTS = Array.from({ length: 18 }, (_, i) => ({
  color: i % 3 === 0 ? '#E5C158' : i % 3 === 1 ? '#DC2626' : '#FAF5EB',
  glow:
    i % 3 === 0
      ? 'rgba(229,193,88,0.65)'
      : i % 3 === 1
        ? 'rgba(220,38,38,0.6)'
        : 'rgba(250,245,235,0.55)',
  delay: `${(i * 0.45) % 3.6}s`,
  duration: `${2.8 + (i % 4) * 0.45}s`,
  hideMobile: i % 2 === 1,
}));

export const Navbar: React.FC<NavbarProps> = ({
  activeSection,
  onSelectSection,
  searchQuery,
  onSearchChange,
  uiLang,
  onToggleUiLang,
  prizeForDiceUrl,
}) => {
  const [isScrolled, setIsScrolled] = useState(false);
  const [searchOpen, setSearchOpen] = useState(false);
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const searchInputRef = useRef<HTMLInputElement>(null);
  const copy = getCopy(uiLang);

  useEffect(() => {
    const onScroll = () => {
      setIsScrolled(window.scrollY > 24);
    };
    onScroll();
    window.addEventListener('scroll', onScroll, { passive: true });
    return () => window.removeEventListener('scroll', onScroll);
  }, []);

  useEffect(() => {
    if (searchOpen) {
      searchInputRef.current?.focus();
    }
  }, [searchOpen]);

  const navItems: Array<{ id: NavSection; label: string }> = [
    { id: 'home', label: copy.navHome },
    { id: 'all', label: copy.navAllVideos },
  ];

  const handleNavClick = (id: NavSection) => {
    onSelectSection(id);
    setMobileMenuOpen(false);
  };

  return (
    <header
      className={`fixed top-0 inset-x-0 z-40 pt-[env(safe-area-inset-top)] transition-colors duration-200 ${
        isScrolled || mobileMenuOpen || searchOpen
          ? 'bg-[#070E0B]/95 backdrop-blur-md border-b border-[#E5C158]/20'
          : 'bg-gradient-to-b from-[#070E0B]/92 via-[#070E0B]/50 to-transparent'
      }`}
    >
      <div className="max-w-[1440px] mx-auto px-3 sm:px-8 h-14 sm:h-16 md:h-20 flex items-center justify-between gap-2 sm:gap-4 md:gap-8">
        {/* Left Zone: Brand + Primary Links */}
        <div className="flex items-center gap-6 lg:gap-9 min-w-0">
          <button
            type="button"
            onClick={() => handleNavClick('home')}
            className="flex items-center shrink-0 focus:outline-none focus-visible:ring-2 focus-visible:ring-[#E5C158] rounded"
            aria-label="FANSUB by PRIZE FOR DICE Home"
          >
            <img
              src="/assets/aistudio/FANSUBW_defc7eb3.png"
              alt="PRIZE FOR DICE | FANSUB"
              className="h-8 sm:h-10 lg:h-11 w-auto object-contain"
              referrerPolicy="no-referrer"
            />
          </button>

          <nav className="hidden lg:flex items-center gap-6" aria-label="Primary Navigation">
            {navItems.map((item) => {
              const isActive = activeSection === item.id && !searchQuery;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => handleNavClick(item.id)}
                  className={`relative py-1 text-sm font-medium whitespace-nowrap shrink-0 transition-colors duration-150 focus:outline-none focus-visible:ring-2 focus-visible:ring-[#E5C158] rounded ${
                    isActive
                      ? 'text-[#FAF5EB] font-semibold'
                      : 'text-[#B9C4BD] hover:text-[#FAF5EB]'
                  }`}
                >
                  {item.label}
                  {isActive && (
                    <span
                      aria-hidden="true"
                      className="absolute inset-x-0 -bottom-1 h-0.5 bg-gradient-to-r from-[#C81E3A] via-[#E5C158] to-[#C81E3A]"
                    />
                  )}
                </button>
              );
            })}
          </nav>
        </div>

        {/* Right Zone: Search, Language Selector, Back to PRIZE FOR DICE */}
        <div className="flex items-center gap-1 sm:gap-3.5 shrink-0">
          {/* Expandable Search */}
          <div className="flex items-center">
            {searchOpen || searchQuery ? (
              <>
                <div className="hidden sm:flex items-center bg-[#12201B] border border-[#E5C158]/30 focus-within:border-[#E5C158] rounded px-2.5 py-1.5 w-64 transition-colors">
                  <Search className="w-4 h-4 text-[#B9C4BD] shrink-0 mr-2" />
                  <input
                    ref={searchInputRef}
                    type="search"
                    value={searchQuery}
                    onChange={(e) => onSearchChange(e.target.value)}
                    placeholder={copy.searchPlaceholder}
                    aria-label={copy.searchPlaceholder}
                    className="bg-transparent text-sm text-[#FAF5EB] placeholder-[#B9C4BD]/70 w-full focus:outline-none"
                  />
                  <button
                    type="button"
                    onClick={() => {
                      onSearchChange('');
                      setSearchOpen(false);
                    }}
                    aria-label="Close search"
                    className="text-[#B9C4BD] hover:text-[#FAF5EB] ml-1 p-0.5 shrink-0"
                  >
                    <X className="w-3.5 h-3.5" />
                  </button>
                </div>
                <button
                  type="button"
                  onClick={() => {
                    onSearchChange('');
                    setSearchOpen(false);
                  }}
                  aria-label="Close search"
                  className="sm:hidden inline-flex items-center justify-center w-10 h-10 text-[#F2D98D] hover:text-[#FAF5EB] transition-colors rounded"
                >
                  <X className="w-5 h-5" />
                </button>
              </>
            ) : (
              <button
                type="button"
                onClick={() => {
                  setMobileMenuOpen(false);
                  setSearchOpen(true);
                }}
                aria-label="Open search"
                className="inline-flex items-center justify-center w-10 h-10 text-[#FAF5EB]/90 hover:text-[#F2D98D] transition-colors rounded focus:outline-none focus-visible:ring-2 focus-visible:ring-[#E5C158]"
              >
                <Search className="w-5 h-5" />
              </button>
            )}
          </div>

          {/* Language Selector */}
          <button
            type="button"
            onClick={() => onToggleUiLang(uiLang === 'en' ? 'th' : 'en')}
            className="inline-flex items-center justify-center gap-1.5 h-9 px-2.5 text-xs font-medium text-[#FAF5EB]/90 hover:text-[#FAF5EB] bg-[#12201B]/60 border border-[#E5C158]/25 hover:border-[#E5C158]/60 rounded transition-colors whitespace-nowrap shrink-0 focus:outline-none focus-visible:ring-2 focus-visible:ring-[#E5C158]"
            aria-label="Switch Language"
          >
            <Globe className="w-3.5 h-3.5 text-[#E5C158]" />
            <span>{uiLang === 'en' ? 'EN' : 'TH'}</span>
          </button>

          {/* Back to PRIZE FOR DICE */}
          <a
            href={prizeForDiceUrl}
            target="_blank"
            rel="noopener noreferrer"
            className="hidden sm:inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-[#FAF5EB] bg-[#12201B] hover:bg-[#C81E3A] border border-[#E5C158]/25 hover:border-[#C81E3A] rounded transition-colors whitespace-nowrap shrink-0 focus:outline-none focus-visible:ring-2 focus-visible:ring-[#E5C158]"
          >
            <span>{copy.backToMainSite}</span>
            <ExternalLink className="w-3 h-3" />
          </a>

          {/* Mobile Menu Toggle */}
          <button
            type="button"
            onClick={() => {
              setSearchOpen(false);
              setMobileMenuOpen((v) => !v);
            }}
            aria-label="Toggle Navigation Menu"
            aria-expanded={mobileMenuOpen}
            className="lg:hidden inline-flex items-center justify-center w-10 h-10 text-[#FAF5EB] hover:text-[#F2D98D] transition-colors rounded focus:outline-none focus-visible:ring-2 focus-visible:ring-[#E5C158]"
          >
            {mobileMenuOpen ? <X className="w-5 h-5" /> : <Menu className="w-5 h-5" />}
          </button>
        </div>
      </div>

      {/* Delicate Twinkling Fairy-Light Strand */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-x-0 bottom-0 flex items-center justify-around px-3 sm:px-6 overflow-hidden translate-y-1/2"
      >
        {FAIRY_LIGHTS.map((light, idx) => (
          <span
            key={idx}
            className={`animate-twinkle rounded-full ${
              light.hideMobile ? 'hidden sm:block w-[3.5px] h-[3.5px]' : 'block w-[3px] h-[3px] sm:w-[3.5px] sm:h-[3.5px]'
            }`}
            style={
              {
                backgroundColor: light.color,
                boxShadow: `0 0 8px 1px ${light.glow}`,
                '--twinkle-delay': light.delay,
                '--twinkle-duration': light.duration,
              } as React.CSSProperties
            }
          />
        ))}
      </div>

      {/* Dedicated Full-Width Mobile Search Bar (<sm) — 16px text avoids iOS Safari auto-zoom */}
      {(searchOpen || searchQuery) && (
        <div className="sm:hidden bg-[#070E0B] border-t border-[#E5C158]/20 px-4 py-3">
          <div className="flex items-center bg-[#12201B] border border-[#E5C158]/30 focus-within:border-[#E5C158] rounded px-3 py-2.5 transition-colors">
            <Search className="w-4 h-4 text-[#B9C4BD] shrink-0 mr-2.5" />
            <input
              type="search"
              autoFocus={searchOpen}
              value={searchQuery}
              onChange={(e) => onSearchChange(e.target.value)}
              placeholder={copy.searchPlaceholder}
              aria-label={copy.searchPlaceholder}
              className="bg-transparent text-base text-[#FAF5EB] placeholder-[#B9C4BD]/70 w-full focus:outline-none"
            />
            {searchQuery && (
              <button
                type="button"
                onClick={() => onSearchChange('')}
                aria-label="Clear search"
                className="text-[#B9C4BD] hover:text-[#FAF5EB] ml-2 p-1 shrink-0"
              >
                <X className="w-4 h-4" />
              </button>
            )}
          </div>
        </div>
      )}

      {/* Mobile Drawer */}
      {mobileMenuOpen && (
        <div className="lg:hidden bg-[#070E0B]/98 backdrop-blur-xl border-t border-[#E5C158]/20 px-4 pt-3 pb-[max(1.25rem,env(safe-area-inset-bottom))] space-y-1.5 shadow-2xl">
          {navItems.map((item) => {
            const isActive = activeSection === item.id && !searchQuery;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => handleNavClick(item.id)}
                className={`flex items-center justify-between w-full text-left px-3.5 py-3 rounded text-sm font-medium transition-colors ${
                  isActive
                    ? 'bg-[#C81E3A]/20 text-[#FAF5EB] border-l-2 border-[#E5C158]'
                    : 'text-[#B9C4BD] hover:text-[#FAF5EB] hover:bg-white/5'
                }`}
              >
                <span>{item.label}</span>
              </button>
            );
          })}
          <a
            href={prizeForDiceUrl}
            target="_blank"
            rel="noopener noreferrer"
            className="flex items-center justify-between w-full px-3.5 py-3 rounded text-sm font-medium text-[#FAF5EB] bg-[#12201B] border border-[#E5C158]/20 mt-2"
          >
            <span>{copy.backToMainSite}</span>
            <ExternalLink className="w-4 h-4 text-[#E5C158]" />
          </a>
        </div>
      )}
    </header>
  );
};
