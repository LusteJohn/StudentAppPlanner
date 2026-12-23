import { usePathname } from 'expo-router';
import { TabTrigger, type TabTriggerSlotProps } from 'expo-router/ui';
import type { ComponentProps, ReactNode } from 'react';
import { useEffect, useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import Animated, { useAnimatedStyle, useSharedValue, withSpring } from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

const INDIGO = '#4F46E5';
const LAVENDER = '#8B5CF6';
const MUTED = '#A0A3AE';
const BAR_BG = '#FFFFFF';

const TAB_COUNT = 3;
const BADGE = 54;
const CUT = 70;

const TABS = [
  { name: 'index', href: '/', icon: '⌂', label: 'Home' },
  { name: 'profile', href: '/profile', icon: '◍', label: 'Profile' },
  { name: 'setting', href: '/setting', icon: '⚙', label: 'Setting' },
] as const;

type TabButtonProps = Omit<TabTriggerSlotProps, 'ref'> &
  Pick<ComponentProps<typeof Pressable>, 'ref'> & {
    icon: string;
    label: string;
  };

export function TabButton({ icon, label, isFocused, ...props }: TabButtonProps) {
  return (
    <Pressable
      {...props}
      accessibilityLabel={label}
      accessibilityRole="tab"
      accessibilityState={{ selected: isFocused }}
      style={styles.tabItem}>
      <View style={styles.iconPlaceholder}>
        <Text style={[styles.icon, { color: isFocused ? LAVENDER : MUTED }]}>{icon}</Text>
      </View>
      <Text
        style={[
          styles.tabLabel,
          isFocused ? styles.tabLabelActive : styles.tabLabelIdle,
          { color: isFocused ? INDIGO : MUTED },
        ]}>
        {label}
      </Text>
      <View style={[styles.underline, isFocused ? styles.underlineActive : styles.underlineIdle]} />
    </Pressable>
  );
}

function activeIndexFor(pathname: string): number {
  const match = TABS.findIndex((tab, index) => {
    if (index === 0) {
      return pathname === '/' || pathname === '/index';
    }
    return pathname.startsWith(tab.href);
  });
  return match < 0 ? 0 : match;
}

export function TabBar({
  children,
  backdropColor = '#3A2BEA',
}: {
  children: ReactNode;
  backdropColor?: string;
}) {
  const insets = useSafeAreaInsets();
  const pathname = usePathname();
  const [barWidth, setBarWidth] = useState(0);

  const activeIndex = activeIndexFor(pathname);
  const badgeX = useSharedValue(0);

  useEffect(() => {
    if (barWidth === 0) {
      return;
    }
    const slot = barWidth / TAB_COUNT;
    const target = slot * activeIndex + slot / 2 - CUT / 2;
    badgeX.value = withSpring(target, { damping: 16, stiffness: 160, mass: 0.7 });
  }, [activeIndex, barWidth, badgeX]);

  const floatStyle = useAnimatedStyle(() => ({
    transform: [{ translateX: badgeX.value }],
    opacity: barWidth === 0 ? 0 : 1,
  }));

  const active = TABS[activeIndex];

  return (
    <View style={styles.wrapper} pointerEvents="box-none">
      <View
        onLayout={(event) => setBarWidth(event.nativeEvent.layout.width)}
        style={[styles.bar, { marginBottom: Math.max(insets.bottom, 12) }]}>
        <Animated.View style={[styles.floatLayer, floatStyle]} pointerEvents="none">
          <View style={[styles.cut, { backgroundColor: backdropColor, borderRadius: CUT / 2 }]} />
          <View
            style={[
              styles.badge,
              {
                backgroundColor: BAR_BG,
                borderColor: INDIGO,
                marginLeft: (CUT - BADGE) / 2,
                marginTop: (CUT - BADGE) / 2 + 6,
              },
            ]}>
            <Text style={[styles.badgeIcon, { color: LAVENDER }]}>{active.icon}</Text>
          </View>
        </Animated.View>

        <View style={styles.row}>{children}</View>
      </View>
    </View>
  );
}

export { TabTrigger };

const styles = StyleSheet.create({
  wrapper: {
    position: 'absolute',
    bottom: 0,
    left: 0,
    right: 0,
    alignItems: 'center',
    zIndex: 20,
  },
  bar: {
    backgroundColor: BAR_BG,
    borderRadius: 30,
    marginHorizontal: 16,
    maxWidth: 460,
    width: '100%',
    paddingBottom: 12,
    shadowColor: '#1B1B2F',
    shadowOpacity: 0.16,
    shadowRadius: 20,
    shadowOffset: { width: 0, height: 10 },
    elevation: 16,
  },
  floatLayer: {
    position: 'absolute',
    top: -CUT / 2 + 2,
    left: 0,
    width: CUT,
    height: CUT,
    alignItems: 'center',
    justifyContent: 'flex-start',
  },
  cut: {
    position: 'absolute',
    top: 0,
    left: 0,
    width: CUT,
    height: CUT,
  },
  badge: {
    width: BADGE,
    height: BADGE,
    borderRadius: BADGE / 2,
    borderWidth: 3,
    alignItems: 'center',
    justifyContent: 'center',
    shadowColor: INDIGO,
    shadowOpacity: 0.28,
    shadowRadius: 12,
    shadowOffset: { width: 0, height: 6 },
    elevation: 10,
  },
  badgeIcon: {
    fontSize: 26,
    fontWeight: '700',
  },
  row: {
    flexDirection: 'row',
    alignItems: 'flex-end',
    paddingTop: 8,
  },
  tabItem: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'flex-end',
    paddingTop: 10,
    gap: 4,
  },
  iconPlaceholder: {
    width: 26,
    height: 26,
    alignItems: 'center',
    justifyContent: 'center',
  },
  icon: {
    fontSize: 22,
    fontWeight: '700',
  },
  tabLabel: {
    fontSize: 11,
  },
  tabLabelActive: {
    fontWeight: '800',
  },
  tabLabelIdle: {
    fontWeight: '600',
  },
  underline: {
    height: 3,
    borderRadius: 2,
    marginTop: 3,
  },
  underlineActive: {
    backgroundColor: '#2B2B38',
    width: 26,
  },
  underlineIdle: {
    backgroundColor: 'transparent',
    width: 26,
  },
});
