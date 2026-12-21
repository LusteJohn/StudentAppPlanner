import AsyncStorage from 'expo-sqlite/kv-store';
import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
  type PropsWithChildren,
} from 'react';
import { useColorScheme } from 'react-native';

export const BACKGROUND_PRESETS = [
  { id: 'paper', label: 'Warm paper', light: '#F6EBDD', dark: '#18191D' },
  { id: 'lavender', label: 'Soft lavender', light: '#EFEEFC', dark: '#1C1B2A' },
  { id: 'peach', label: 'Peach', light: '#FFF0E4', dark: '#291E19' },
  { id: 'sage', label: 'Soft sage', light: '#EDF3E9', dark: '#1D261F' },
  { id: 'light', label: 'Light', light: '#FFFFFF', dark: '#0B0B0F' },
] as const;

export const BOX_TEXT_PRESETS = [
  { id: 'ink', label: 'Ink', light: '#242329', dark: '#F5F1EC' },
  { id: 'plum', label: 'Plum', light: '#51406F', dark: '#D7CBFF' },
  { id: 'forest', label: 'Forest', light: '#355548', dark: '#C7E4D3' },
] as const;

export type BackgroundPreset = (typeof BACKGROUND_PRESETS)[number]['id'];
export type BoxTextPreset = (typeof BOX_TEXT_PRESETS)[number]['id'];

type StoredAppearance = {
  backgroundPreset: BackgroundPreset;
  boxTextPreset: BoxTextPreset;
};

type AppearanceContextValue = StoredAppearance & {
  backgroundColor: string;
  boxTextColor: string;
  isReady: boolean;
  error: string | null;
  setBackgroundPreset: (preset: BackgroundPreset) => Promise<void>;
  setBoxTextPreset: (preset: BoxTextPreset) => Promise<void>;
};

const STORAGE_KEY = 'app-appearance';
const DEFAULT_APPEARANCE: StoredAppearance = {
  backgroundPreset: 'paper',
  boxTextPreset: 'ink',
};

const AppearanceContext = createContext<AppearanceContextValue | null>(null);
export const BoxTextColorContext = createContext<string | null>(null);

function isBackgroundPreset(value: unknown): value is BackgroundPreset {
  return BACKGROUND_PRESETS.some((preset) => preset.id === value);
}

function isBoxTextPreset(value: unknown): value is BoxTextPreset {
  return BOX_TEXT_PRESETS.some((preset) => preset.id === value);
}

function isStoredAppearance(value: unknown): value is StoredAppearance {
  if (typeof value !== 'object' || value === null) {
    return false;
  }

  const appearance = value as Record<string, unknown>;
  return (
    isBackgroundPreset(appearance.backgroundPreset) && isBoxTextPreset(appearance.boxTextPreset)
  );
}

function errorMessage(error: unknown): string {
  return error instanceof Error ? error.message : 'Could not save appearance settings.';
}

export function AppearanceProvider({ children }: PropsWithChildren) {
  const isDark = useColorScheme() === 'dark';
  const [storedAppearance, setStoredAppearance] = useState(DEFAULT_APPEARANCE);
  const [isReady, setIsReady] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const storedAppearanceRef = useRef(DEFAULT_APPEARANCE);

  useEffect(() => {
    let active = true;

    AsyncStorage.getItem(STORAGE_KEY)
      .then((storedValue) => {
        if (!storedValue) {
          return;
        }

        const parsedValue: unknown = JSON.parse(storedValue);
        if (!isStoredAppearance(parsedValue)) {
          throw new Error('Saved appearance settings are invalid.');
        }

        if (active) {
          storedAppearanceRef.current = parsedValue;
          setStoredAppearance(parsedValue);
        }
      })
      .catch((loadError: unknown) => {
        if (active) {
          setError(errorMessage(loadError));
          console.error('Failed to load appearance settings.', loadError);
        }
      })
      .finally(() => {
        if (active) {
          setIsReady(true);
        }
      });

    return () => {
      active = false;
    };
  }, []);

  const saveAppearance = useCallback(async (nextAppearance: StoredAppearance) => {
    setError(null);

    try {
      await AsyncStorage.setItem(STORAGE_KEY, JSON.stringify(nextAppearance));
      storedAppearanceRef.current = nextAppearance;
      setStoredAppearance(nextAppearance);
    } catch (saveError: unknown) {
      setError(errorMessage(saveError));
      console.error('Failed to save appearance settings.', saveError);
      throw saveError;
    }
  }, []);

  const setBackgroundPreset = useCallback(
    (backgroundPreset: BackgroundPreset) =>
      saveAppearance({ ...storedAppearanceRef.current, backgroundPreset }),
    [saveAppearance]
  );

  const setBoxTextPreset = useCallback(
    (boxTextPreset: BoxTextPreset) =>
      saveAppearance({ ...storedAppearanceRef.current, boxTextPreset }),
    [saveAppearance]
  );

  const background = BACKGROUND_PRESETS.find(
    (preset) => preset.id === storedAppearance.backgroundPreset
  ) ?? BACKGROUND_PRESETS[0];
  const boxText = BOX_TEXT_PRESETS.find(
    (preset) => preset.id === storedAppearance.boxTextPreset
  ) ?? BOX_TEXT_PRESETS[0];

  const contextValue = useMemo<AppearanceContextValue>(
    () => ({
      ...storedAppearance,
      backgroundColor: isDark ? background.dark : background.light,
      boxTextColor: isDark ? boxText.dark : boxText.light,
      isReady,
      error,
      setBackgroundPreset,
      setBoxTextPreset,
    }),
    [
      background,
      boxText,
      error,
      isDark,
      isReady,
      setBackgroundPreset,
      setBoxTextPreset,
      storedAppearance,
    ]
  );

  return <AppearanceContext.Provider value={contextValue}>{children}</AppearanceContext.Provider>;
}

export function useAppearance(): AppearanceContextValue {
  const context = useContext(AppearanceContext);
  if (!context) {
    throw new Error('useAppearance must be used within an AppearanceProvider.');
  }
  return context;
}
