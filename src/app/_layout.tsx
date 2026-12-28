import { DefaultTheme, ThemeProvider } from "expo-router";
import { TabList, TabSlot, Tabs } from "expo-router/ui";
import * as SplashScreen from "expo-splash-screen";
import { useEffect } from "react";
import { StyleSheet } from "react-native";
import { GestureHandlerRootView } from "react-native-gesture-handler";

import { AnimatedSplashOverlay } from "@/components/animated-icon";
import { TabBar, TabButton, TabTrigger } from "@/components/bottom-nav";
import { AppearanceProvider } from "@/contexts/appearance-context";
import { initializeDatabase } from "@/database";

SplashScreen.preventAutoHideAsync();

function RootTabs() {
  return (
    <Tabs>
      <TabSlot style={styles.slot} />
      <TabList asChild>
        <TabBar>
          <TabTrigger name="index" href="/" asChild>
            <TabButton icon="home" label="Home" />
          </TabTrigger>
          <TabTrigger name="subject" href="/subject" asChild>
            <TabButton icon="albums" label="Subjects" />
          </TabTrigger>
          <TabTrigger name="learning-materials" href="/learning-materials" asChild>
            <TabButton icon="document-text" label="Materials" />
          </TabTrigger>
          <TabTrigger name="profile" href="/profile" asChild>
            <TabButton icon="person-circle" label="Profile" />
          </TabTrigger>
          <TabTrigger name="setting" href="/setting" asChild>
            <TabButton icon="settings" label="Setting" />
          </TabTrigger>
        </TabBar>
      </TabList>
    </Tabs>
  );
}

export default function TabLayout() {
  useEffect(() => {
    void initializeDatabase().catch((error: unknown) => {
      console.error("Failed to initialize the local database.", error);
    });
  }, []);

  return (
    <GestureHandlerRootView style={styles.root}>
      <ThemeProvider value={DefaultTheme}>
        <AppearanceProvider>
          <AnimatedSplashOverlay />
          <RootTabs />
        </AppearanceProvider>
      </ThemeProvider>
    </GestureHandlerRootView>
  );
}

const styles = StyleSheet.create({
  root: {
    flex: 1,
  },
  slot: {
    height: "100%",
  },
});
