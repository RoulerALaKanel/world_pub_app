import React, { createContext, useContext, useState, useEffect } from 'react';
import AsyncStorage from '@react-native-async-storage/async-storage';

type AppMode = 'influencers' | 'brands';

interface AppModeContextType {
  mode: AppMode;
  setMode: (mode: AppMode) => void;
  isInfluencerMode: boolean;
  isBrandMode: boolean;
}

const AppModeContext = createContext<AppModeContextType | null>(null);

const STORAGE_KEY = 'app_mode';

export function AppModeProvider({ children }: { children: React.ReactNode }) {
  const [mode, setModeState] = useState<AppMode>('influencers');

  useEffect(() => {
    AsyncStorage.getItem(STORAGE_KEY).then(saved => {
      if (saved === 'influencers' || saved === 'brands') setModeState(saved);
    });
  }, []);

  const setMode = (m: AppMode) => {
    setModeState(m);
    AsyncStorage.setItem(STORAGE_KEY, m);
  };

  return (
    <AppModeContext.Provider value={{
      mode,
      setMode,
      isInfluencerMode: mode === 'influencers',
      isBrandMode: mode === 'brands',
    }}>
      {children}
    </AppModeContext.Provider>
  );
}

export function useAppMode() {
  const ctx = useContext(AppModeContext);
  if (!ctx) throw new Error('useAppMode must be used within AppModeProvider');
  return ctx;
}
