import { createContext, useContext, useEffect, useState, useCallback } from 'react';
import { useColorScheme, Platform } from 'react-native';
import { AppTheme, darkTheme, lightTheme, ThemeMode } from '@/constants/theme';

const THEME_KEY = '@ai-study/theme';

async function readTheme(): Promise<string | null> {
  if (Platform.OS === 'web') {
    try { return localStorage.getItem(THEME_KEY); } catch { return null; }
  }
  try {
    const AsyncStorage = require('@react-native-async-storage/async-storage').default;
    return await AsyncStorage.getItem(THEME_KEY);
  } catch {
    return null;
  }
}

async function writeTheme(value: string): Promise<void> {
  if (Platform.OS === 'web') {
    try { localStorage.setItem(THEME_KEY, value); } catch { /* ignore */ }
    return;
  }
  try {
    const AsyncStorage = require('@react-native-async-storage/async-storage').default;
    await AsyncStorage.setItem(THEME_KEY, value);
  } catch { /* ignore */ }
}

interface ThemeContextValue {
  theme: AppTheme;
  mode: ThemeMode;
  setMode: (mode: ThemeMode) => void;
  toggle: () => void;
}

const ThemeContext = createContext<ThemeContextValue | undefined>(undefined);

export function ThemeProvider({ children }: { children: React.ReactNode }) {
  const systemMode = useColorScheme() as ThemeMode;
  const [mode, setModeState] = useState<ThemeMode>('light');

  useEffect(() => {
    readTheme().then((stored) => {
      if (stored === 'light' || stored === 'dark') {
        setModeState(stored);
      } else if (systemMode) {
        setModeState(systemMode);
      }
    });
  }, [systemMode]);

  const setMode = useCallback((m: ThemeMode) => {
    setModeState(m);
    writeTheme(m);
  }, []);

  const toggle = useCallback(() => {
    setMode(mode === 'dark' ? 'light' : 'dark');
  }, [mode, setMode]);

  const theme = mode === 'dark' ? darkTheme : lightTheme;

  return (
    <ThemeContext.Provider value={{ theme, mode, setMode, toggle }}>
      {children}
    </ThemeContext.Provider>
  );
}

export function useTheme() {
  const ctx = useContext(ThemeContext);
  if (!ctx) throw new Error('useTheme must be used within ThemeProvider');
  return ctx;
}
