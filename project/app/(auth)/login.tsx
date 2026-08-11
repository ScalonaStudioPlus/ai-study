import { useState } from 'react';
import {
  View,
  Text,
  TextInput,
  TouchableOpacity,
  StyleSheet,
  KeyboardAvoidingView,
  Platform,
  ScrollView,
  Dimensions,
} from 'react-native';
import { Link, useRouter } from 'expo-router';
import { LinearGradient } from 'expo-linear-gradient';
import { useAuth } from '@/contexts/AuthContext';
import { Brain, Mail, Lock, Eye, EyeOff } from 'lucide-react-native';

const { height } = Dimensions.get('window');

export default function LoginScreen() {
  const { signIn } = useAuth();
  const router = useRouter();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const handleSignIn = async () => {
    if (!email || !password) {
      setError('Por favor completa todos los campos');
      return;
    }
    setLoading(true);
    setError(null);
    const { error: signInError } = await signIn(email.trim(), password);
    setLoading(false);
    if (signInError) {
      setError(signInError);
    } else {
      router.replace('/(tabs)');
    }
  };

  return (
    <View style={styles.root}>
      <LinearGradient
        colors={['#07081A', '#0C0E24', '#10143A']}
        style={StyleSheet.absoluteFill}
      />

      <KeyboardAvoidingView
        style={styles.flex}
        behavior={Platform.OS === 'ios' ? 'padding' : undefined}
      >
        <ScrollView
          contentContainerStyle={styles.scroll}
          keyboardShouldPersistTaps="handled"
          showsVerticalScrollIndicator={false}
        >
          {/* ── Logo ── */}
          <View style={styles.logoWrap}>
            {/* Outer soft glow */}
            <View style={styles.glowRing1} />
            <View style={styles.glowRing2} />
            {/* Icon box */}
            <LinearGradient
              colors={['#5865F2', '#7B4FD6']}
              start={{ x: 0, y: 0 }}
              end={{ x: 1, y: 1 }}
              style={styles.iconBox}
            >
              <Brain size={52} color="#FFFFFF" strokeWidth={1.8} />
            </LinearGradient>
          </View>

          {/* ── Title ── */}
          <Text style={styles.title}>AI STUDY</Text>
          <Text style={styles.subtitle}>
            Tu asistente inteligente{'\n'}para aprender cualquier cosa
          </Text>

          {/* ── Error ── */}
          {error ? (
            <View style={styles.errorBox}>
              <Text style={styles.errorText}>{error}</Text>
            </View>
          ) : null}

          {/* ── Form ── */}
          <View style={styles.form}>
            <View style={styles.field}>
              <Mail size={18} color="#6B7DB3" strokeWidth={1.8} />
              <TextInput
                style={styles.input}
                placeholder="Correo electrónico"
                placeholderTextColor="#3D4F80"
                value={email}
                onChangeText={setEmail}
                autoCapitalize="none"
                keyboardType="email-address"
                autoCorrect={false}
              />
            </View>

            <View style={styles.field}>
              <Lock size={18} color="#6B7DB3" strokeWidth={1.8} />
              <TextInput
                style={styles.input}
                placeholder="Contraseña"
                placeholderTextColor="#3D4F80"
                value={password}
                onChangeText={setPassword}
                secureTextEntry={!showPassword}
              />
              <TouchableOpacity
                onPress={() => setShowPassword(!showPassword)}
                hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}
              >
                {showPassword
                  ? <Eye size={18} color="#6B7DB3" strokeWidth={1.8} />
                  : <EyeOff size={18} color="#6B7DB3" strokeWidth={1.8} />
                }
              </TouchableOpacity>
            </View>

            <TouchableOpacity
              onPress={handleSignIn}
              disabled={loading}
              activeOpacity={0.85}
            >
              <LinearGradient
                colors={['#5865F2', '#7B4FD6']}
                start={{ x: 0, y: 0 }}
                end={{ x: 1, y: 0 }}
                style={[styles.btn, loading && styles.btnDisabled]}
              >
                <Text style={styles.btnText}>
                  {loading ? 'Iniciando...' : 'Iniciar sesión'}
                </Text>
              </LinearGradient>
            </TouchableOpacity>

            <View style={styles.footerRow}>
              <Text style={styles.footerText}>¿No tienes cuenta? </Text>
              <Link href="/(auth)/register" asChild>
                <TouchableOpacity hitSlop={{ top: 8, bottom: 8, left: 4, right: 4 }}>
                  <Text style={styles.linkText}>Regístrate</Text>
                </TouchableOpacity>
              </Link>
            </View>
          </View>
        </ScrollView>
      </KeyboardAvoidingView>
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: '#07081A' },
  flex: { flex: 1 },
  scroll: {
    flexGrow: 1,
    alignItems: 'center',
    paddingHorizontal: 28,
    paddingBottom: 48,
    minHeight: height,
    justifyContent: 'center',
  },

  // ── Logo ──
  logoWrap: {
    width: 170,
    height: 170,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 28,
    marginTop: 16,
  },
  glowRing1: {
    position: 'absolute',
    width: 170,
    height: 170,
    borderRadius: 85,
    backgroundColor: 'rgba(88, 101, 242, 0.14)',
  },
  glowRing2: {
    position: 'absolute',
    width: 136,
    height: 136,
    borderRadius: 68,
    backgroundColor: 'rgba(123, 79, 214, 0.18)',
  },
  iconBox: {
    width: 108,
    height: 108,
    borderRadius: 30,
    justifyContent: 'center',
    alignItems: 'center',
    shadowColor: '#5865F2',
    shadowOffset: { width: 0, height: 8 },
    shadowOpacity: 0.55,
    shadowRadius: 20,
    elevation: 14,
  },

  // ── Title ──
  title: {
    fontSize: 34,
    fontFamily: 'Nunito-ExtraBold',
    fontWeight: '700',
    color: '#FFFFFF',
    letterSpacing: 8,
    marginBottom: 10,
    textAlign: 'center',
  },
  subtitle: {
    fontSize: 15,
    fontFamily: 'Nunito-Regular',
    fontWeight: '400',
    color: 'rgba(180, 190, 230, 0.75)',
    textAlign: 'center',
    lineHeight: 23,
    marginBottom: 32,
  },

  // ── Error ──
  errorBox: {
    backgroundColor: 'rgba(239,68,68,0.12)',
    borderRadius: 12,
    padding: 12,
    marginBottom: 16,
    borderLeftWidth: 3,
    borderLeftColor: '#EF4444',
    width: '100%',
  },
  errorText: {
    color: '#FCA5A5',
    fontSize: 13,
    fontFamily: 'Nunito-Regular',
  },

  // ── Form ──
  form: { width: '100%' },
  field: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: 'rgba(255,255,255,0.06)',
    borderRadius: 14,
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.08)',
    paddingHorizontal: 16,
    height: 56,
    marginBottom: 14,
    gap: 12,
  },
  input: {
    flex: 1,
    fontSize: 15,
    fontFamily: 'Nunito-Regular',
    fontWeight: '400',
    color: '#FFFFFF',
    height: '100%',
  },

  // ── Button ──
  btn: {
    height: 56,
    borderRadius: 16,
    justifyContent: 'center',
    alignItems: 'center',
    marginTop: 4,
    shadowColor: '#5865F2',
    shadowOffset: { width: 0, height: 6 },
    shadowOpacity: 0.5,
    shadowRadius: 14,
    elevation: 8,
  },
  btnDisabled: { opacity: 0.6 },
  btnText: {
    color: '#FFFFFF',
    fontSize: 17,
    fontFamily: 'Nunito-Bold',
    fontWeight: '600',
    letterSpacing: 0.3,
  },

  // ── Footer ──
  footerRow: {
    flexDirection: 'row',
    justifyContent: 'center',
    alignItems: 'center',
    marginTop: 22,
  },
  footerText: {
    fontSize: 15,
    fontFamily: 'Nunito-Regular',
    fontWeight: '400',
    color: 'rgba(180, 190, 230, 0.6)',
  },
  linkText: {
    fontSize: 15,
    fontFamily: 'Nunito-ExtraBold',
    fontWeight: '700',
    color: '#8B9CF8',
  },
});
