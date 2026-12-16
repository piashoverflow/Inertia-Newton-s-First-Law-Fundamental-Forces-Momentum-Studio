import React from 'react';
import { Atom, Compass, Gauge, RotateCcw } from 'lucide-react';
import { LabModule, Language } from '../types/physics';
import { getText } from '../data/translations';

interface TopNavBarProps {
  activeModule: LabModule;
  onSelectModule: (mod: LabModule) => void;
  lang: Language;
  onToggleLang: (lang: Language) => void;
  onReset: () => void;
}

export const TopNavBar: React.FC<TopNavBarProps> = ({
  activeModule,
  onSelectModule,
  lang,
  onToggleLang,
  onReset,
}) => {
  const t = getText(lang);

  const tabs: { id: LabModule; label: string; icon: React.ReactNode }[] = [
    { id: 'inertia', label: t.tab1, icon: <Compass className="w-3.5 h-3.5 shrink-0" /> },
    { id: 'forces', label: t.tab2, icon: <Atom className="w-3.5 h-3.5 shrink-0" /> },
    { id: 'momentum', label: t.tab3, icon: <Gauge className="w-3.5 h-3.5 shrink-0" /> },
  ];

  return (
    <header className="sticky top-0 z-30 bg-white/95 backdrop-blur-md border-b border-sky-200 shadow-xs">
      <div className="max-w-[1680px] mx-auto px-4 lg:px-5 py-2.5 flex flex-wrap xl:flex-nowrap items-center justify-between gap-3">
        {/* Left: Dynamic Studio Title */}
        <div className="flex items-center gap-2.5 min-w-0 shrink">
          <div className="w-8 h-8 rounded-xl bg-sky-600 text-white flex items-center justify-center font-bold text-sm shadow-xs shrink-0">
            F
          </div>
          <h1 className="text-[15px] sm:text-base font-bold text-slate-950 tracking-tight truncate">
            {t.studioTitle}
          </h1>
        </div>

        {/* Center: 3 Interactive Lab Mode Tabs (Pill Navigation) */}
        <nav
          aria-label="Physics Lab Modules"
          className="order-3 xl:order-2 w-full xl:w-auto flex items-center justify-center overflow-x-auto"
        >
          <div className="inline-flex items-center gap-1 p-1 bg-sky-100/80 border border-sky-200 rounded-full">
            {tabs.map((tab) => {
              const active = activeModule === tab.id;
              return (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => onSelectModule(tab.id)}
                  className={`flex items-center gap-1.5 px-3.5 py-1.5 rounded-full text-xs sm:text-[13px] font-semibold transition-all whitespace-nowrap shrink-0 cursor-pointer ${
                    active
                      ? 'bg-emerald-600 text-white shadow-sm'
                      : 'text-slate-700 hover:text-slate-950 hover:bg-white/70'
                  }`}
                >
                  {tab.icon}
                  <span>{tab.label}</span>
                </button>
              );
            })}
          </div>
        </nav>

        {/* Right: Language Switcher, Reset button & Institution Badge */}
        <div className="order-2 xl:order-3 flex items-center gap-2 shrink-0">
          <div
            role="group"
            aria-label="Language toggle"
            className="inline-flex items-center p-0.5 bg-sky-100 border border-sky-200 rounded-full"
          >
            <button
              type="button"
              onClick={() => onToggleLang('bn')}
              className={`px-2.5 py-1 rounded-full text-xs font-bold transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                lang === 'bn'
                  ? 'bg-slate-950 text-white shadow-xs'
                  : 'text-slate-700 hover:text-slate-950'
              }`}
            >
              বাংলা
            </button>
            <button
              type="button"
              onClick={() => onToggleLang('en')}
              className={`px-2.5 py-1 rounded-full text-xs font-bold transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                lang === 'en'
                  ? 'bg-slate-950 text-white shadow-xs'
                  : 'text-slate-700 hover:text-slate-950'
              }`}
            >
              English
            </button>
          </div>

          <button
            type="button"
            onClick={onReset}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full text-xs font-semibold text-slate-800 bg-white border border-sky-200 hover:border-sky-400 hover:bg-sky-50 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            <RotateCcw className="w-3.5 h-3.5 text-sky-700" />
            <span>{t.reset}</span>
          </button>

          <span className="bg-rose-50 border border-rose-300 text-rose-600 font-extrabold px-3 py-1 rounded-full text-sm whitespace-nowrap shrink-0">
            উদ্ভাস
          </span>
        </div>
      </div>
    </header>
  );
};
