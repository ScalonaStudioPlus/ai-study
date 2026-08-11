import { View, Text, TouchableOpacity, StyleSheet, ViewStyle } from 'react-native';
import { Colors, Radius, FontSize, Spacing } from '@/constants/theme';
import { ReactNode } from 'react';

type ButtonColor = 'green' | 'blue' | 'red' | 'purple' | 'yellow' | 'white';

const COLOR_MAP: Record<ButtonColor, { bg: string; shadow: string; text: string }> = {
  green: { bg: Colors.featherGreen, shadow: Colors.featherGreenDark, text: '#FFFFFF' },
  blue: { bg: Colors.macaw, shadow: Colors.macawDark, text: '#FFFFFF' },
  red: { bg: Colors.cardinal, shadow: Colors.cardinalDark, text: '#FFFFFF' },
  purple: { bg: Colors.beetle, shadow: Colors.beetleDark, text: '#FFFFFF' },
  yellow: { bg: Colors.bee, shadow: Colors.beeDark, text: '#4B4B4B' },
  white: { bg: Colors.snow, shadow: Colors.swan, text: Colors.eel },
};

interface DuoButtonProps {
  label: string;
  onPress: () => void;
  color?: ButtonColor;
  disabled?: boolean;
  icon?: ReactNode;
  style?: ViewStyle;
  size?: 'sm' | 'md' | 'lg';
}

export function DuoButton({
  label,
  onPress,
  color = 'green',
  disabled = false,
  icon,
  style,
  size = 'md',
}: DuoButtonProps) {
  const c = COLOR_MAP[color];
  const height = size === 'sm' ? 44 : size === 'lg' ? 56 : 48;
  const fontSize = size === 'sm' ? FontSize.base : size === 'lg' ? FontSize.md : FontSize.base;

  return (
    <TouchableOpacity
      onPress={onPress}
      disabled={disabled}
      activeOpacity={0.85}
      style={[
        styles.button,
        {
          height,
          backgroundColor: disabled ? Colors.disabledBg : c.bg,
          borderBottomWidth: 4,
          borderBottomColor: disabled ? Colors.disabledShadow : c.shadow,
          borderRadius: Radius.button,
        },
        style,
      ]}
    >
      {icon}
      <Text
        style={[
          styles.label,
          { fontSize, color: disabled ? Colors.disabledText : c.text },
        ]}
      >
        {label}
      </Text>
    </TouchableOpacity>
  );
}

const styles = StyleSheet.create({
  button: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: Spacing.sm,
    paddingHorizontal: Spacing.lg,
  },
  label: {
    fontFamily: 'Nunito-Bold',
    fontWeight: '700',
    letterSpacing: 0.5,
    textTransform: 'uppercase',
  },
});
