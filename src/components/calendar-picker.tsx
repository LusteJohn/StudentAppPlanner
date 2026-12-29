import Ionicons from '@expo/vector-icons/Ionicons';
import { useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';

import { Palette } from '@/constants/theme';

const MONTHS = [
  'January',
  'February',
  'March',
  'April',
  'May',
  'June',
  'July',
  'August',
  'September',
  'October',
  'November',
  'December',
];
const WEEKDAYS = ['S', 'M', 'T', 'W', 'T', 'F', 'S'];

type CalendarPickerProps = {
  /** Selected date as YYYY-MM-DD, or '' when unset. */
  value: string;
  onChange: (date: string) => void;
};

function pad(n: number): string {
  return String(n).padStart(2, '0');
}

function toISO(year: number, month: number, day: number): string {
  return `${year}-${pad(month + 1)}-${pad(day)}`;
}

function parse(value: string): { year: number; month: number; day: number } | null {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(value);
  if (!match) return null;
  return { year: Number(match[1]), month: Number(match[2]) - 1, day: Number(match[3]) };
}

/**
 * A self-contained inline calendar (no native date-picker dependency).
 * Tapping a day selects it; arrows change the month.
 */
export default function CalendarPicker({ value, onChange }: CalendarPickerProps) {
  const initial = parse(value);
  const today = new Date();
  const [viewYear, setViewYear] = useState(initial?.year ?? today.getFullYear());
  const [viewMonth, setViewMonth] = useState(initial?.month ?? today.getMonth());

  const g = parse(value);

  const firstDayOfMonth = new Date(viewYear, viewMonth, 1).getDay();
  const daysInMonth = new Date(viewYear, viewMonth + 1, 0).getDate();
  const cells: (number | null)[] = [];
  for (let i = 0; i < firstDayOfMonth; i += 1) cells.push(null);
  for (let d = 1; d <= daysInMonth; d += 1) cells.push(d);

  const shiftMonth = (delta: number) => {
    const next = new Date(viewYear, viewMonth + delta, 1);
    setViewYear(next.getFullYear());
    setViewMonth(next.getMonth());
  };

  const todayISO = toISO(today.getFullYear(), today.getMonth(), today.getDate());

  return (
    <View style={styles.wrap}>
      <View style={styles.header}>
        <Pressable
          accessibilityLabel="Previous month"
          accessibilityRole="button"
          onPress={() => shiftMonth(-1)}
          style={styles.navButton}>
          <Ionicons name="chevron-back" size={18} color={Palette.primaryDeep} />
        </Pressable>
        <Text style={styles.monthLabel}>
          {MONTHS[viewMonth]} {viewYear}
        </Text>
        <Pressable
          accessibilityLabel="Next month"
          accessibilityRole="button"
          onPress={() => shiftMonth(1)}
          style={styles.navButton}>
          <Ionicons name="chevron-forward" size={18} color={Palette.primaryDeep} />
        </Pressable>
      </View>

      <View style={styles.weekdayRow}>
        {WEEKDAYS.map((day, i) => (
          <Text key={`${day}-${i}`} style={styles.weekday}>
            {day}
          </Text>
        ))}
      </View>

      <View style={styles.grid}>
        {cells.map((day, index) => {
          if (day === null) {
            return <View key={`empty-${index}`} style={styles.dayCell} />;
          }
          const iso = toISO(viewYear, viewMonth, day);
          const selected = g !== null && iso === value;
          const isToday = iso === todayISO;
          return (
            <Pressable
              accessibilityLabel={`Day ${day}`}
              accessibilityRole="button"
              accessibilityState={{ selected }}
              key={iso}
              onPress={() => onChange(iso)}
              style={[styles.dayCell, isToday && styles.dayCellToday, selected && styles.dayCellSelected]}>
              <Text
                style={[
                  styles.dayText,
                  isToday && styles.dayTextToday,
                  selected && styles.dayTextSelected,
                ]}>
                {day}
              </Text>
            </Pressable>
          );
        })}
      </View>

      <View style={styles.footer}>
        {value ? (
          <Text style={styles.selectedLabel}>Selected: {value}</Text>
        ) : (
          <Text style={styles.selectedLabel}>Pick a due date</Text>
        )}
        {value ? (
          <Pressable
            accessibilityLabel="Clear due date"
            accessibilityRole="button"
            onPress={() => onChange('')}
            style={styles.clearButton}>
            <Text style={styles.clearText}>Clear</Text>
          </Pressable>
        ) : null}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: {
    backgroundColor: Palette.surfaceMuted,
    borderRadius: 16,
    padding: 10,
  },
  header: {
    alignItems: 'center',
    flexDirection: 'row',
    justifyContent: 'space-between',
    marginBottom: 6,
  },
  navButton: {
    alignItems: 'center',
    backgroundColor: Palette.surface,
    borderRadius: 10,
    height: 32,
    justifyContent: 'center',
    width: 32,
  },
  monthLabel: {
    color: Palette.ink,
    fontSize: 14,
    fontWeight: '800',
  },
  weekdayRow: {
    flexDirection: 'row',
    marginBottom: 2,
  },
  weekday: {
    color: Palette.muted,
    fontSize: 10,
    fontWeight: '800',
    textAlign: 'center',
    width: '14.2857%',
  },
  grid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
  },
  dayCell: {
    alignItems: 'center',
    aspectRatio: 1,
    borderRadius: 10,
    justifyContent: 'center',
    width: '14.2857%',
  },
  dayCellToday: {
    backgroundColor: Palette.primaryTint,
  },
  dayCellSelected: {
    backgroundColor: Palette.primary,
  },
  dayText: {
    color: Palette.ink,
    fontSize: 12,
    fontWeight: '600',
  },
  dayTextToday: {
    color: Palette.primaryDeep,
    fontWeight: '800',
  },
  dayTextSelected: {
    color: Palette.onPrimary,
    fontWeight: '900',
  },
  footer: {
    alignItems: 'center',
    flexDirection: 'row',
    justifyContent: 'space-between',
    marginTop: 8,
  },
  selectedLabel: {
    color: Palette.inkSoft,
    fontSize: 11,
    fontWeight: '700',
  },
  clearButton: {
    backgroundColor: Palette.surface,
    borderRadius: 8,
    paddingHorizontal: 10,
    paddingVertical: 4,
  },
  clearText: {
    color: '#D9557A',
    fontSize: 11,
    fontWeight: '800',
  },
});
