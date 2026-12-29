import Ionicons from '@expo/vector-icons/Ionicons';
import { useState } from 'react';
import { ActivityIndicator, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { CardShadow, Palette } from '@/constants/theme';
import {
  BACKGROUND_PRESETS,
  BOX_TEXT_PRESETS,
  type BackgroundPreset,
  type BoxTextPreset,
  useAppearance,
} from '@/contexts/appearance-context';

function getErrorMessage(error: unknown): string {
  return error instanceof Error ? error.message : 'Could not save this setting.';
}

export default function SettingScreen() {
  const appearance = useAppearance();
  const colors = {
    surface: Palette.surface,
    text: Palette.ink,
    muted: Palette.muted,
    border: Palette.border,
  };
  const [busy, setBusy] = useState(false);
  const [actionError, setActionError] = useState<string | null>(null);

  const saveSetting = async (update: () => Promise<void>) => {
    setBusy(true);
    setActionError(null);
    try {
      await update();
    } catch (error: unknown) {
      setActionError(getErrorMessage(error));
    } finally {
      setBusy(false);
    }
  };

  const selectBackground = (preset: BackgroundPreset) =>
    saveSetting(() => appearance.setBackgroundPreset(preset));
  const selectBoxText = (preset: BoxTextPreset) =>
    saveSetting(() => appearance.setBoxTextPreset(preset));

  return (
    <View style={[styles.root, { backgroundColor: appearance.backgroundColor }]}>
      <SafeAreaView edges={['top']} style={styles.safeArea}>
        <ScrollView
          contentContainerStyle={styles.content}
          showsVerticalScrollIndicator={false}>
          <View style={styles.heading}>
            <Text style={[styles.eyebrow, { color: colors.muted }]}>PERSONALIZE</Text>
            <Text style={[styles.title, { color: colors.text }]}>Settings</Text>
            <Text style={[styles.subtitle, { color: colors.muted }]}>
              Make your study space feel like yours.
            </Text>
          </View>

          {!appearance.isReady && (
            <View style={styles.loading}>
              <ActivityIndicator color={appearance.boxTextColor} />
              <Text style={[styles.loadingText, { color: colors.muted }]}>
                Loading your preferences…
              </Text>
            </View>
          )}

          <View style={[styles.section, { backgroundColor: colors.surface }]}>
            <View style={styles.sectionHeading}>
              <Text style={[styles.sectionTitle, { color: appearance.boxTextColor }]}>
                App background
              </Text>
              <Text style={[styles.sectionDescription, { color: colors.muted }]}>
                Choose the color behind your pages.
              </Text>
            </View>
            <View style={styles.options}>
              {BACKGROUND_PRESETS.map((preset) => {
                const swatchColor = preset.light;
                const selected = appearance.backgroundPreset === preset.id;
                return (
                  <Pressable
                    accessibilityRole="button"
                    accessibilityState={{ selected }}
                    disabled={!appearance.isReady || busy}
                    key={preset.id}
                    onPress={() => void selectBackground(preset.id)}
                    style={[
                      styles.option,
                      { borderColor: selected ? Palette.primary : colors.border },
                    ]}>
                    <View style={[styles.swatch, { backgroundColor: swatchColor }]} />
                    <Text style={[styles.optionLabel, { color: appearance.boxTextColor }]}>
                      {preset.label}
                    </Text>
                    {selected && (
                      <Ionicons name="checkmark-circle" size={18} color={Palette.primary} />
                    )}
                  </Pressable>
                );
              })}
            </View>
          </View>

          <View style={[styles.section, { backgroundColor: colors.surface }]}>
            <View style={styles.sectionHeading}>
              <Text style={[styles.sectionTitle, { color: appearance.boxTextColor }]}>
                Box content text
              </Text>
              <Text style={[styles.sectionDescription, { color: colors.muted }]}>
                Update text color inside cards and content boxes.
              </Text>
            </View>
            <View style={styles.options}>
              {BOX_TEXT_PRESETS.map((preset) => {
                const swatchColor = preset.light;
                const selected = appearance.boxTextPreset === preset.id;
                return (
                  <Pressable
                    accessibilityRole="button"
                    accessibilityState={{ selected }}
                    disabled={!appearance.isReady || busy}
                    key={preset.id}
                    onPress={() => void selectBoxText(preset.id)}
                    style={[
                      styles.option,
                      { borderColor: selected ? Palette.primary : colors.border },
                    ]}>
                    <View
                      style={[
                        styles.swatch,
                        styles.textSwatch,
                        {
                          backgroundColor: colors.surface,
                          borderColor: colors.border,
                        },
                      ]}>
                      <Text style={[styles.swatchLetter, { color: swatchColor }]}>Aa</Text>
                    </View>
                    <Text style={[styles.optionLabel, { color: appearance.boxTextColor }]}>
                      {preset.label}
                    </Text>
                    {selected && (
                      <Ionicons name="checkmark-circle" size={18} color={Palette.primary} />
                    )}
                  </Pressable>
                );
              })}
            </View>
          </View>

          <View style={[styles.preview, { backgroundColor: colors.surface }]}>
            <Text style={[styles.previewEyebrow, { color: colors.muted }]}>PREVIEW</Text>
            <Text style={[styles.previewTitle, { color: appearance.boxTextColor }]}>
              A calmer study space
            </Text>
            <Text style={[styles.previewBody, { color: appearance.boxTextColor }]}>
              Your selected text color appears inside cards like this one.
            </Text>
          </View>

          {(actionError || appearance.error) && (
            <Text accessibilityRole="alert" style={styles.error}>
              {actionError ?? appearance.error}
            </Text>
          )}

          {busy && (
            <View style={styles.saving}>
              <ActivityIndicator color={appearance.boxTextColor} />
              <Text style={[styles.loadingText, { color: colors.muted }]}>Saving preference…</Text>
            </View>
          )}
        </ScrollView>
      </SafeAreaView>
    </View>
  );
}

const styles = StyleSheet.create({
  root: {
    flex: 1,
  },
  safeArea: {
    flex: 1,
  },
  content: {
    alignSelf: 'center',
    gap: 18,
    maxWidth: 620,
    paddingBottom: 110,
    paddingHorizontal: 22,
    paddingTop: 22,
    width: '100%',
  },
  heading: {
    gap: 5,
    marginBottom: 4,
  },
  eyebrow: {
    fontSize: 10,
    fontWeight: '800',
    letterSpacing: 1.4,
  },
  title: {
    fontSize: 30,
    fontWeight: '800',
    letterSpacing: -0.5,
  },
  subtitle: {
    fontSize: 13,
  },
  loading: {
    alignItems: 'center',
    flexDirection: 'row',
    gap: 10,
  },
  loadingText: {
    fontSize: 12,
  },
  section: {
    borderRadius: 22,
    padding: 18,
    ...CardShadow,
  },
  sectionHeading: {
    gap: 4,
    marginBottom: 14,
  },
  sectionTitle: {
    fontSize: 16,
    fontWeight: '800',
  },
  sectionDescription: {
    fontSize: 12,
    lineHeight: 18,
  },
  options: {
    gap: 9,
  },
  option: {
    alignItems: 'center',
    borderRadius: 15,
    borderWidth: 1.5,
    flexDirection: 'row',
    gap: 12,
    minHeight: 54,
    paddingHorizontal: 12,
    paddingVertical: 8,
  },
  swatch: {
    borderRadius: 12,
    height: 34,
    width: 34,
  },
  textSwatch: {
    alignItems: 'center',
    borderWidth: 1,
    justifyContent: 'center',
  },
  swatchLetter: {
    fontSize: 12,
    fontWeight: '800',
  },
  optionLabel: {
    flex: 1,
    fontSize: 13,
    fontWeight: '700',
  },
  checkmark: {
    fontSize: 17,
    fontWeight: '900',
  },
  preview: {
    borderRadius: 22,
    padding: 18,
    ...CardShadow,
  },
  previewEyebrow: {
    fontSize: 9,
    fontWeight: '800',
    letterSpacing: 1.3,
  },
  previewTitle: {
    fontSize: 17,
    fontWeight: '800',
    marginTop: 8,
  },
  previewBody: {
    fontSize: 12,
    lineHeight: 18,
    marginTop: 4,
  },
  error: {
    color: '#D9557A',
    fontSize: 12,
  },
  saving: {
    alignItems: 'center',
    flexDirection: 'row',
    gap: 10,
    justifyContent: 'center',
  },
});
