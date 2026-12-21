import { useEffect } from 'react';
import { DarkTheme, DefaultTheme, ThemeProvider } from 'expo-router';
import * as SplashScreen from 'expo-splash-screen';
import { useColorScheme } from 'react-native';

import { AnimatedSplashOverlay } from '@/components/animated-icon';
import AppTabs from '@/components/app-tabs';
import { AppearanceProvider } from '@/contexts/appearance-context';
import { initializeDatabase } from '@/database';

SplashScreen.preventAutoHideAsync();

export default function TabLayout() {
  const colorScheme = useColorScheme();

  useEffect(() => {
    void initializeDatabase().catch((error: unknown) => {
      console.error('Failed to initialize the local database.', error);
    });
  }, []);

  return (
    <ThemeProvider value={colorScheme === 'dark' ? DarkTheme : DefaultTheme}>
      <AppearanceProvider>
        <AnimatedSplashOverlay />
        <AppTabs />
      </AppearanceProvider>
    </ThemeProvider>
  );
}
