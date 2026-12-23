import { useEffect } from 'react';
import { DarkTheme, DefaultTheme, ThemeProvider } from 'expo-router';
import { TabList, TabSlot, Tabs } from 'expo-router/ui';
import * as SplashScreen from 'expo-splash-screen';
import { StyleSheet, useColorScheme } from 'react-native';

import { AnimatedSplashOverlay } from '@/components/animated-icon';
import { TabBar, TabButton, TabTrigger } from '@/components/bottom-nav';
import { AppearanceProvider, useAppearance } from '@/contexts/appearance-context';
import { initializeDatabase } from '@/database';

SplashScreen.preventAutoHideAsync();

function RootTabs() {
  const appearance = useAppearance();

  return (
    <Tabs>
      <TabSlot style={styles.slot} />
      <TabList asChild>
        <TabBar backdropColor={appearance.backgroundColor}>
          <TabTrigger name="index" href="/" asChild>
            <TabButton icon="⌂" label="Home" />
          </TabTrigger>
          <TabTrigger name="profile" href="/profile" asChild>
            <TabButton icon="◍" label="Profile" />
          </TabTrigger>
          <TabTrigger name="setting" href="/setting" asChild>
            <TabButton icon="⚙" label="Setting" />
          </TabTrigger>
        </TabBar>
      </TabList>
    </Tabs>
  );
}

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
        <RootTabs />
      </AppearanceProvider>
    </ThemeProvider>
  );
}

const styles = StyleSheet.create({
  slot: {
    height: '100%',
  },
});
