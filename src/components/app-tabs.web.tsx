import {
  Tabs,
  TabList,
  TabTrigger,
  TabSlot,
  TabTriggerSlotProps,
  TabListProps,
} from 'expo-router/ui';
import type { ComponentProps } from 'react';
import { Pressable, StyleSheet, Text, useColorScheme, View } from 'react-native';

export default function AppTabs() {
  return (
    <Tabs>
      <TabSlot style={{ height: '100%' }} />
      <TabList asChild>
        <CustomTabList>
          <TabTrigger name="index" href="/" asChild>
            <TabButton>Home</TabButton>
          </TabTrigger>
          <TabTrigger name="explore" href="/explore" asChild>
            <TabButton>Explore</TabButton>
          </TabTrigger>
          <TabTrigger name="profile" href="/profile" asChild>
            <TabButton>Profile</TabButton>
          </TabTrigger>
          <TabTrigger name="setting" href="/setting" asChild>
            <TabButton>Settings</TabButton>
          </TabTrigger>
        </CustomTabList>
      </TabList>
    </Tabs>
  );
}

type TabButtonProps = Omit<TabTriggerSlotProps, 'ref'> & Pick<ComponentProps<typeof Pressable>, 'ref'>;

export function TabButton({ children, isFocused, ...props }: TabButtonProps) {
  return (
    <Pressable
      {...props}
      style={StyleSheet.flatten([styles.tabButtonView, isFocused && styles.focusedTab])}>
      <Text style={[styles.tabLabel, isFocused && styles.focusedTabLabel]}>{children}</Text>
    </Pressable>
  );
}

export function CustomTabList(props: TabListProps) {
  const scheme = useColorScheme();

  return (
    <View {...props} style={StyleSheet.flatten([styles.tabListContainer, props.style])}>
      <View
        style={[
          styles.innerContainer,
          { backgroundColor: scheme === 'dark' ? '#24252B' : '#282A30' },
        ]}>
        {props.children}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  tabListContainer: {
    position: 'absolute',
    bottom: 8,
    left: 0,
    right: 0,
    paddingHorizontal: 16,
    justifyContent: 'center',
    alignItems: 'center',
    flexDirection: 'row',
    zIndex: 10,
  },
  innerContainer: {
    width: '100%',
    maxWidth: 430,
    padding: 7,
    borderRadius: 28,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
  },
  tabButtonView: {
    flex: 1,
    alignItems: 'center',
    paddingVertical: 11,
    borderRadius: 22,
  },
  focusedTab: {
    backgroundColor: '#EF985C',
  },
  tabLabel: {
    color: '#F6F1EA',
    fontSize: 12,
    fontWeight: '700',
  },
  focusedTabLabel: {
    color: '#282A30',
  },
});
