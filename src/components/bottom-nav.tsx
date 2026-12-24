import Ionicons from '@expo/vector-icons/Ionicons';
import { usePathname } from 'expo-router';
import { TabTrigger, type TabTriggerSlotProps } from 'expo-router/ui';
import { useEffect, useRef, useState, type ComponentProps, type ReactNode } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import Animated, { useAnimatedStyle, useSharedValue, withTiming } from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { Palette } from '@/constants/theme';
import { useAppearance } from '@/contexts/appearance-context';

const ACCENT = Palette.primaryDeep;
const ACCENT_SOFT = Palette.primarySoft;
const MUTED = Palette.muted;
const BAR_COLOR = Palette.surface;

const BAR_HEIGHT = 56;
const RADIUS = 22;
const BADGE = 44;
const BADGE_LIFT = 3;
const TOP = BADGE / 2 + BADGE_LIFT;
const NOTCH = 64;
const NOTCH_DEPTH = NOTCH / 2;

type IconName = 'home' | 'albums' | 'document-text' | 'person-circle' | 'settings';

const TAB_ICONS: IconName[] = ['home', 'albums', 'document-text', 'person-circle', 'settings'];

type TabButtonProps = Omit<TabTriggerSlotProps, 'ref'> &
  Pick<ComponentProps<typeof Pressable>, 'ref'> & {
    icon: IconName;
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
      <View style={styles.iconSlot}>
        {!isFocused && <Ionicons name={`${icon}-outline`} size={24} color={MUTED} />}
      </View>
      <Text numberOfLines={1} style={[styles.label, isFocused && styles.labelActive]}>
        {label}
      </Text>
    </Pressable>
  );
}

function activeIndexFor(pathname: string): number {
  if (pathname.startsWith('/learning-materials')) return 2;
  if (pathname.startsWith('/subject')) return 1;
  if (pathname.startsWith('/profile')) return 3;
  if (pathname.startsWith('/setting')) return 4;
  return 0;
}

export function TabBar({ children }: { children: ReactNode }) {
  const insets = useSafeAreaInsets();
  const appearance = useAppearance();
  const activeIndex = activeIndexFor(usePathname());
  const activeIcon = TAB_ICONS[activeIndex];

  const [width, setWidth] = useState(0);
  const lastWidth = useRef(0);
  const cx = useSharedValue(0);

  useEffect(() => {
    if (!width) return;
    const target = (width / TAB_ICONS.length) * (activeIndex + 0.5);
    cx.set(lastWidth.current === width ? withTiming(target, { duration: 280 }) : target);
    lastWidth.current = width;
  }, [activeIndex, width, cx]);

  const notchStyle = useAnimatedStyle(() => ({
    transform: [{ translateX: cx.get() - NOTCH / 2 }],
  }));

  return (
    <View
      style={[styles.wrapper, { paddingBottom: Math.max(insets.bottom, 8) }]}
      pointerEvents="box-none">
      <View style={styles.host} onLayout={(e) => setWidth(e.nativeEvent.layout.width)}>
        <View style={styles.bar}>
          <View style={styles.row}>{children}</View>

          {/* Page-colored disc clipped to the bar top, carving the concave notch. */}
          <View style={styles.notchClip} pointerEvents="none">
            {width > 0 && (
              <Animated.View
                style={[
                  styles.notchDisc,
                  { backgroundColor: appearance.backgroundColor },
                  notchStyle,
                ]}
              />
            )}
          </View>
        </View>

        {width > 0 && (
          <Animated.View style={[styles.badgeHost, notchStyle]} pointerEvents="none">
            <View style={styles.badge}>
              <Ionicons name={activeIcon} size={23} color={ACCENT_SOFT} />
              <Ionicons
                name={`${activeIcon}-outline`}
                size={23}
                color={ACCENT}
                style={styles.badgeOutline}
              />
            </View>
          </Animated.View>
        )}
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
    paddingHorizontal: 16,
    alignItems: 'center',
    zIndex: 20,
  },
  host: {
    width: '100%',
    maxWidth: 460,
    height: TOP + BAR_HEIGHT,
  },
  bar: {
    position: 'absolute',
    top: TOP,
    left: 0,
    right: 0,
    height: BAR_HEIGHT,
    borderRadius: RADIUS,
    backgroundColor: BAR_COLOR,
    overflow: 'hidden',
    shadowColor: '#8A78C8',
    shadowOpacity: 0.18,
    shadowRadius: 16,
    shadowOffset: { width: 0, height: 8 },
    elevation: 10,
  },
  row: {
    flex: 1,
    flexDirection: 'row',
  },
  notchClip: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    height: NOTCH_DEPTH,
    overflow: 'hidden',
  },
  notchDisc: {
    position: 'absolute',
    top: -NOTCH / 2,
    left: 0,
    width: NOTCH,
    height: NOTCH,
    borderRadius: NOTCH / 2,
    // left is driven by translateX in notchStyle
  },
  badgeHost: {
    position: 'absolute',
    top: 0,
    left: 0,
    width: NOTCH,
    height: NOTCH,
    alignItems: 'center',
    justifyContent: 'flex-start',
  },
  badge: {
    marginTop: BADGE_LIFT,
    width: BADGE,
    height: BADGE,
    borderRadius: BADGE / 2,
    backgroundColor: Palette.primaryTint,
    alignItems: 'center',
    justifyContent: 'center',
    shadowColor: '#8A78C8',
    shadowOpacity: 0.2,
    shadowRadius: 8,
    shadowOffset: { width: 0, height: 4 },
    elevation: 6,
  },
  badgeOutline: {
    position: 'absolute',
  },
  tabItem: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'flex-end',
    paddingBottom: 7,
    gap: 3,
  },
  iconSlot: {
    height: 24,
    justifyContent: 'center',
  },
  label: {
    fontSize: 11,
    fontWeight: '500',
    color: MUTED,
  },
  labelActive: {
    fontWeight: '800',
    color: Palette.primaryDeep,
  },
});
