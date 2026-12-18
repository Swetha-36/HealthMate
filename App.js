import React, { useEffect } from 'react';
import { Platform, useColorScheme } from 'react-native';
import { StatusBar } from 'expo-status-bar';
import * as SystemUI from 'expo-system-ui';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import { AppDataProvider } from './src/hooks/useAppData';
import AppNavigator from './src/navigation/AppNavigator';
import { ThemeContext, lightTheme, darkTheme } from './src/constants/theme';

export default function App() {
  const theme = useColorScheme() === 'dark' ? darkTheme : lightTheme;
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
      <SafeAreaProvider>
        <AppDataProvider>
          <StatusBar style={theme.dark ? 'light' : 'dark'} />
          <AppNavigator />
        </AppDataProvider>
      </SafeAreaProvider>
    </ThemeContext.Provider>
  );
}
