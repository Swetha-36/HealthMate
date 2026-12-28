import React, { useEffect, useMemo } from 'react';
import { Platform, useColorScheme } from 'react-native';
import { StatusBar } from 'expo-status-bar';
import * as SystemUI from 'expo-system-ui';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import { AppDataProvider, useAppData } from './src/hooks/useAppData';
import { LanguageProvider } from './src/contexts/LanguageContext';
import { ToastProvider } from './src/contexts/ToastContext';
import ToastHost from './src/components/common/ToastHost';
import AppNavigator from './src/navigation/AppNavigator';
import {
  ThemeContext,
  darkLargeTheme,
  darkTheme,
  lightLargeTheme,
  lightTheme,
} from './src/constants/theme';

function ThemedAppShell() {
  const systemScheme = useColorScheme();
  const { preferences } = useAppData();
  const appearanceMode = preferences?.appearanceMode || 'system';
  const largeTextMode = Boolean(preferences?.largeTextMode);

  const theme = useMemo(() => {
    const useDark =
      appearanceMode === 'dark'
        ? true
        : appearanceMode === 'light'
          ? false
          : systemScheme === 'dark';
    if (useDark) {
      return largeTextMode ? darkLargeTheme : darkTheme;
    }
    return largeTextMode ? lightLargeTheme : lightTheme;
  }, [appearanceMode, largeTextMode, systemScheme]);

  useEffect(() => {
    if (Platform.OS === 'web' && typeof document !== 'undefined') {
      document.documentElement.style.colorScheme = theme.dark ? 'dark' : 'light';
      document.body.style.backgroundColor = theme.COLORS.background;
    } else {
      SystemUI.setBackgroundColorAsync(theme.COLORS.background).catch(() => {});
    }
  }, [theme]);

  return (
    <ThemeContext.Provider value={theme}>
      <LanguageProvider>
        <ToastProvider>
          <StatusBar style={theme.dark ? 'light' : 'dark'} />
          <AppNavigator />
          <ToastHost />
        </ToastProvider>
      </LanguageProvider>
    </ThemeContext.Provider>
  );
}

export default function App() {
  return (
    <SafeAreaProvider>
      <AppDataProvider>
        <ThemedAppShell />
      </AppDataProvider>
    </SafeAreaProvider>
  );
}
