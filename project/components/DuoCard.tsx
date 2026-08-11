import { View, Text, StyleSheet, ViewStyle } from 'react-native';
import { Colors, Radius, FontSize, Spacing } from '@/constants/theme';
import { ReactNode } from 'react';

interface DuoCardProps {
  children: ReactNode;
  style?: ViewStyle;
  borderColor?: string;
}

export function DuoCard({ children, style, borderColor }: DuoCardProps) {
  return (
    <View
      style={[
        styles.card,
        { borderColor: borderColor || Colors.swan },
        style,
      ]}
    >
      {children}
    </View>
  );
}

const styles = StyleSheet.create({
  card: {
    backgroundColor: Colors.snow,
    borderRadius: Radius.card,
    borderWidth: 2,
    overflow: 'hidden',
  },
});
