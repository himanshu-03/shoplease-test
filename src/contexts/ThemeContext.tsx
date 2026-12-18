import React, { createContext, useContext, useEffect, useState } from 'react';

export type ThemeMode = 'light' | 'dark' | 'system';

interface ThemeContextValue {
  theme: ThemeMode;
  setTheme: (mode: ThemeMode) => void;
  largeText: boolean;
  setLargeText: (enabled: boolean) => void;
}

const ThemeContext = createContext<ThemeContextValue | null>(null);

export function ThemeProvider({ children }: { children: React.ReactNode }) {
  const [theme, setThemeState] = useState<ThemeMode>(() => {
    const saved = localStorage.getItem('shoplease_theme');
    return saved === 'light' || saved === 'dark' || saved === 'system' ? saved : 'light';
  });

  const [largeText, setLargeTextState] = useState<boolean>(() => {
    return localStorage.getItem('shoplease_large_text') === 'true';
  });

  useEffect(() => {
    const root = document.documentElement;
    const apply = () => {
      const prefersDark = window.matchMedia('(prefers-color-scheme: dark)').matches;
      const isDark = theme === 'dark' || (theme === 'system' && prefersDark);
      root.classList.toggle('dark', isDark);
    };
    apply();
    localStorage.setItem('shoplease_theme', theme);

    if (theme === 'system') {
      const mq = window.matchMedia('(prefers-color-scheme: dark)');
      mq.addEventListener('change', apply);
      return () => mq.removeEventListener('change', apply);
    }
  }, [theme]);

  useEffect(() => {
    document.documentElement.classList.toggle('text-scale-large', largeText);
    localStorage.setItem('shoplease_large_text', String(largeText));
  }, [largeText]);

  return (
    <ThemeContext.Provider
      value={{
        theme,
        setTheme: setThemeState,
        largeText,
        setLargeText: setLargeTextState,
      }}
    >
      {children}
    </ThemeContext.Provider>
  );
}

export function useTheme() {
  const ctx = useContext(ThemeContext);
  if (!ctx) throw new Error('useTheme must be used inside ThemeProvider');
  return ctx;
}
