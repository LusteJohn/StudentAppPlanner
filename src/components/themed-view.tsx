import { View, type ViewProps } from 'react-native';

import { BoxTextColorContext, useAppearance } from '@/contexts/appearance-context';
import { ThemeColor } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';

export type ThemedViewProps = ViewProps & {
  lightColor?: string;
  darkColor?: string;
  type?: ThemeColor;
};

export function ThemedView({ style, lightColor, darkColor, type, ...otherProps }: ThemedViewProps) {
  const theme = useTheme();
  const appearance = useAppearance();
  const backgroundColor =
    type === undefined || type === 'background' ? appearance.backgroundColor : theme[type];
  const view = (
    <View style={[{ backgroundColor }, style]} {...otherProps} />
  );

  if (type === 'backgroundElement' || type === 'backgroundSelected') {
    return (
      <BoxTextColorContext.Provider value={appearance.boxTextColor}>
        {view}
      </BoxTextColorContext.Provider>
    );
  }

  return view;
}
