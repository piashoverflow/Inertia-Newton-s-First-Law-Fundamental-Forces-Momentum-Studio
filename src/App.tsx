/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import { useState, useCallback, useEffect } from 'react';
import { LabModule, Language } from './types/physics';
import { TopNavBar } from './components/TopNavBar';
import { Module1Inertia } from './components/Module1Inertia';
import { Module2Forces } from './components/Module2Forces';
import { Module3Momentum } from './components/Module3Momentum';

export default function App() {
  const [activeModule, setActiveModule] = useState<LabModule>('inertia');
  const [lang, setLang] = useState<Language>('bn');
  const [resetSignal, setResetSignal] = useState<number>(0);

  useEffect(() => {
    document.documentElement.lang = lang;
  }, [lang]);

  const handleReset = useCallback(() => {
    setResetSignal((prev) => prev + 1);
  }, []);

  return (
    <div className="min-h-screen bg-sky-50 text-slate-950 flex flex-col">
      <TopNavBar
        activeModule={activeModule}
        onSelectModule={setActiveModule}
        lang={lang}
        onToggleLang={setLang}
        onReset={handleReset}
      />

      <main className="flex-1 w-full max-w-[1680px] mx-auto px-3 sm:px-4 lg:px-5 py-3.5">
        {activeModule === 'inertia' && (
          <Module1Inertia lang={lang} resetSignal={resetSignal} />
        )}
        {activeModule === 'forces' && (
          <Module2Forces lang={lang} resetSignal={resetSignal} />
        )}
        {activeModule === 'momentum' && (
          <Module3Momentum lang={lang} resetSignal={resetSignal} />
        )}
      </main>
    </div>
  );
}
