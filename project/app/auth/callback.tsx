import { useEffect, useState } from 'react';
import { View, Text, StyleSheet, ActivityIndicator } from 'react-native';
import { router, useLocalSearchParams } from 'expo-router';
import { LinearGradient } from 'expo-linear-gradient';
import { supabase } from '@/lib/supabase';
import { Colors, FontSize, FontWeight, Spacing } from '@/constants/theme';
import { CheckCircle, XCircle } from 'lucide-react-native';

export default function AuthCallbackScreen() {
  const params = useLocalSearchParams();
  const [status, setStatus] = useState<'loading' | 'success' | 'error'>('loading');
  const [message, setMessage] = useState('Verificando tu cuenta...');

  useEffect(() => {
    const handleCallback = async () => {
      try {
        const token_hash = params.token_hash as string;
        const type = params.type as string;

        if (token_hash && type) {
          const { error } = await supabase.auth.verifyOtp({ token_hash, type: type as any });
          if (error) {
            setStatus('error');
            setMessage('El enlace de verificación es inválido o ha expirado.');
            return;
          }
        }

        const { data } = await supabase.auth.getSession();
        if (data.session) {
          setStatus('success');
          setMessage('¡Cuenta verificada exitosamente!');
          setTimeout(() => router.replace('/(tabs)'), 1500);
        } else {
          setStatus('success');
          setMessage('¡Cuenta verificada! Ahora puedes iniciar sesión.');
          setTimeout(() => router.replace('/(auth)/login'), 1500);
        }
      } catch {
        setStatus('error');
        setMessage('Ocurrió un error al verificar tu cuenta.');
      }
    };

    handleCallback();
  }, []);

  return (
    <LinearGradient colors={Colors.gradientSplash} style={styles.container}>
      <View style={styles.content}>
        {status === 'loading' && (
          <>
            <ActivityIndicator size="large" color={Colors.primary400} style={styles.icon} />
            <Text style={styles.title}>Verificando</Text>
          </>
        )}
        {status === 'success' && (
          <>
            <CheckCircle size={64} color={Colors.success500} strokeWidth={1.5} style={styles.icon} />
            <Text style={styles.title}>Verificado</Text>
          </>
        )}
        {status === 'error' && (
          <>
            <XCircle size={64} color={Colors.error500} strokeWidth={1.5} style={styles.icon} />
            <Text style={styles.title}>Error</Text>
          </>
        )}
        <Text style={styles.message}>{message}</Text>
      </View>
    </LinearGradient>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, justifyContent: 'center', alignItems: 'center' },
  content: { alignItems: 'center', paddingHorizontal: Spacing.xl },
  icon: { marginBottom: Spacing.lg },
  title: {
    color: '#FFFFFF',
    fontSize: FontSize.xl,
    fontFamily: 'Nunito-ExtraBold',
    fontWeight: FontWeight.bold,
    marginBottom: Spacing.sm,
  },
  message: {
    color: Colors.neutral300,
    fontSize: FontSize.base,
    fontFamily: 'Nunito-Regular',
    textAlign: 'center',
    lineHeight: 22,
  },
});
