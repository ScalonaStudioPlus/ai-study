import { useEffect, useRef } from 'react';
import { View, Text, StyleSheet, Animated, Dimensions } from 'react-native';
import { LinearGradient } from 'expo-linear-gradient';
import { Brain } from 'lucide-react-native';
import { Colors, FontSize, FontWeight, Spacing } from '@/constants/theme';

const { width } = Dimensions.get('window');

interface SplashScreenProps {
  onFinish?: () => void;
}

export default function SplashScreen({ onFinish }: SplashScreenProps) {
  const progressAnim = useRef(new Animated.Value(0)).current;
  const opacityAnim = useRef(new Animated.Value(0)).current;
  const scaleAnim = useRef(new Animated.Value(0.8)).current;
  const glowAnim = useRef(new Animated.Value(0)).current;

  useEffect(() => {
    Animated.sequence([
      Animated.parallel([
        Animated.timing(opacityAnim, { toValue: 1, duration: 600, useNativeDriver: true }),
        Animated.spring(scaleAnim, { toValue: 1, tension: 60, friction: 8, useNativeDriver: true }),
      ]),
      Animated.loop(
        Animated.sequence([
          Animated.timing(glowAnim, { toValue: 1, duration: 1200, useNativeDriver: true }),
          Animated.timing(glowAnim, { toValue: 0, duration: 1200, useNativeDriver: true }),
        ]),
        { iterations: 3 }
      ),
    ]).start();

    Animated.timing(progressAnim, {
      toValue: 1,
      duration: 2800,
      useNativeDriver: false,
    }).start(() => {
      if (onFinish) onFinish();
    });
  }, []);

  const progressWidth = progressAnim.interpolate({
    inputRange: [0, 1],
    outputRange: ['0%', '100%'],
  });

  const glowOpacity = glowAnim.interpolate({
    inputRange: [0, 1],
    outputRange: [0.3, 0.9],
  });

  return (
    <LinearGradient colors={['#08091A', '#0E1128', '#12163A']} style={styles.container}>
      <Animated.View style={[styles.center, { opacity: opacityAnim, transform: [{ scale: scaleAnim }] }]}>
        {/* Glow ring */}
        <Animated.View style={[styles.glowRing, { opacity: glowOpacity }]} />

        {/* Icon container */}
        <LinearGradient
          colors={['#6366F1', '#4F46E5', '#3B82F6']}
          style={styles.iconContainer}
          start={{ x: 0, y: 0 }}
          end={{ x: 1, y: 1 }}
        >
          <Brain size={56} color="#FFFFFF" strokeWidth={1.5} />
        </LinearGradient>

        <Text style={styles.title}>AI STUDY</Text>
        <Text style={styles.subtitle}>Tu compañero inteligente de estudio</Text>
      </Animated.View>

      {/* Bottom loader */}
      <View style={styles.bottomSection}>
        <Text style={styles.loadingText}>Cargando...</Text>
        <View style={styles.progressTrack}>
          <Animated.View style={[styles.progressFill, { width: progressWidth }]}>
            <LinearGradient
              colors={['#6366F1', '#3B82F6']}
              start={{ x: 0, y: 0 }}
              end={{ x: 1, y: 0 }}
              style={StyleSheet.absoluteFill}
            />
          </Animated.View>
        </View>
      </View>
    </LinearGradient>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  center: {
    alignItems: 'center',
    flex: 1,
    justifyContent: 'center',
  },
  glowRing: {
    position: 'absolute',
    width: 180,
    height: 180,
    borderRadius: 90,
    backgroundColor: 'transparent',
    borderWidth: 40,
    borderColor: 'rgba(99,102,241,0.18)',
  },
  iconContainer: {
    width: 112,
    height: 112,
    borderRadius: 32,
    justifyContent: 'center',
    alignItems: 'center',
    marginBottom: Spacing.xl,
    shadowColor: '#6366F1',
    shadowOffset: { width: 0, height: 8 },
    shadowOpacity: 0.6,
    shadowRadius: 24,
    elevation: 20,
  },
  title: {
    color: '#FFFFFF',
    fontSize: 36,
    fontFamily: 'Nunito-ExtraBold',
    fontWeight: '700',
    letterSpacing: 8,
    marginBottom: Spacing.sm,
  },
  subtitle: {
    color: 'rgba(165, 180, 252, 0.8)',
    fontSize: FontSize.base,
    fontFamily: 'Nunito-Regular',
    letterSpacing: 0.5,
    textAlign: 'center',
  },
  bottomSection: {
    width: '100%',
    paddingHorizontal: Spacing.xl,
    paddingBottom: 56,
    alignItems: 'center',
  },
  loadingText: {
    color: 'rgba(148, 163, 184, 0.7)',
    fontSize: FontSize.sm,
    fontFamily: 'Nunito-Regular',
    marginBottom: Spacing.sm,
    letterSpacing: 1,
  },
  progressTrack: {
    width: '100%',
    height: 4,
    backgroundColor: 'rgba(255,255,255,0.08)',
    borderRadius: 2,
    overflow: 'hidden',
  },
  progressFill: {
    height: '100%',
    borderRadius: 2,
    overflow: 'hidden',
  },
});
