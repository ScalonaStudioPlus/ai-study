import { useState, useEffect, useCallback } from 'react';
import {
  View, Text, StyleSheet, ScrollView, TouchableOpacity,
  SafeAreaView, Alert, Image,
} from 'react-native';
import { ChevronRight, Settings, LogOut, Trophy, Swords, RefreshCw } from 'lucide-react-native';
import { router } from 'expo-router';
import { useAuth } from '@/contexts/AuthContext';
import { supabase } from '@/lib/supabase';
import { Colors, FontSize, Spacing, Radius } from '@/constants/theme';

// ── Palette (light) ──────────────────────────────────────────────────────────
const L = {
  bg: '#F5F5F7',
  card: '#FFFFFF',
  border: '#EBEBEB',
  text: '#1C1C1E',
  sub: '#8E8E93',
  accent: '#5B5FEF',
};

// XP needed per level (level N requires N * 500 XP total to reach next)
function xpForLevel(level: number) { return level * 500; }

function getLevelLabel(level: number) {
  if (level < 3) return 'Principiante';
  if (level < 6) return 'Básico';
  if (level < 10) return 'Intermedio';
  if (level < 15) return 'Avanzado';
  return 'Experto';
}

// ── Avatar placeholder ────────────────────────────────────────────────────────
function AvatarCircle({ initials }: { initials: string }) {
  return (
    <View style={a.ring}>
      <View style={a.inner}>
        <Text style={a.text}>{initials}</Text>
      </View>
    </View>
  );
}
const a = StyleSheet.create({
  ring: { width: 80, height: 80, borderRadius: 40, backgroundColor: '#EAE9FF', justifyContent: 'center', alignItems: 'center', marginRight: 16 },
  inner: { width: 72, height: 72, borderRadius: 36, backgroundColor: '#C7C5FF', justifyContent: 'center', alignItems: 'center' },
  text: { fontFamily: 'Nunito-ExtraBold', fontSize: 28, color: '#5B5FEF' },
});

// ── Menu Row ─────────────────────────────────────────────────────────────────
function MenuRow({
  icon, label, sub, onPress, last,
}: { icon: React.ReactNode; label: string; sub?: string; onPress?: () => void; last?: boolean }) {
  return (
    <TouchableOpacity
      style={[m.row, last && m.lastRow]}
      onPress={onPress}
      activeOpacity={0.7}
    >
      <View style={m.iconBox}>{icon}</View>
      <View style={m.textBlock}>
        <Text style={m.label}>{label}</Text>
        {sub ? <Text style={m.sub}>{sub}</Text> : null}
      </View>
      <ChevronRight size={18} color={L.sub} strokeWidth={2} />
    </TouchableOpacity>
  );
}
const m = StyleSheet.create({
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingVertical: 14,
    paddingHorizontal: 16,
    borderBottomWidth: 1,
    borderBottomColor: L.border,
    backgroundColor: L.card,
  },
  lastRow: { borderBottomWidth: 0 },
  iconBox: {
    width: 40,
    height: 40,
    borderRadius: 12,
    backgroundColor: L.bg,
    justifyContent: 'center',
    alignItems: 'center',
    marginRight: 14,
  },
  textBlock: { flex: 1 },
  label: { fontFamily: 'Nunito-Bold', fontSize: 15, color: L.text },
  sub: { fontFamily: 'Nunito-Regular', fontSize: 13, color: L.sub, marginTop: 1 },
});

// ── Main Screen ───────────────────────────────────────────────────────────────
export default function ProfileScreen() {
  const { user, signOut } = useAuth();
  const [profile, setProfile] = useState({
    username: '', email: '', xp: 0, level: 1, streak: 0, best_streak: 0,
  });
  const [achievements, setAchievements] = useState(0);
  const [lastSync, setLastSync] = useState<string | null>(null);
  const [syncing, setSyncing] = useState(false);

  const loadProfile = useCallback(async () => {
    if (!user) return;
    try {
      const { data } = await supabase
        .from('profiles')
        .select('username, email, xp, level, streak, best_streak')
        .eq('id', user.id)
        .maybeSingle();
      if (data) {
        setProfile({
          username: data.username || '',
          email: data.email || user.email || '',
          xp: data.xp || 0,
          level: data.level || 1,
          streak: data.streak || 0,
          best_streak: data.best_streak || 0,
        });
      }
      const { count } = await supabase
        .from('study_sessions')
        .select('id', { count: 'exact', head: true })
        .eq('user_id', user.id);
      setAchievements(Math.min(count || 0, 30));
    } catch (_) {}
  }, [user]);

  useEffect(() => { loadProfile(); }, [loadProfile]);

  const handleSync = async () => {
    setSyncing(true);
    await loadProfile();
    const now = new Date();
    const timeStr = now.toLocaleTimeString('es', { hour: '2-digit', minute: '2-digit' });
    setLastSync(`Hoy, ${timeStr}`);
    setSyncing(false);
  };

  const handleSignOut = () => {
    Alert.alert('Cerrar sesión', '¿Seguro que quieres cerrar sesión?', [
      { text: 'Cancelar', style: 'cancel' },
      {
        text: 'Cerrar sesión',
        style: 'destructive',
        onPress: async () => {
          await signOut();
          router.replace('/(auth)/login');
        },
      },
    ]);
  };

  const initials = (profile.username || user?.email || 'U').charAt(0).toUpperCase();
  const displayName = profile.username || user?.email?.split('@')[0] || 'Estudiante';
  const displayEmail = profile.email || user?.email || '';
  const levelLabel = getLevelLabel(profile.level);
  const xpForNext = xpForLevel(profile.level);
  const xpProgress = Math.min(profile.xp % 500, xpForNext);
  const progressRatio = Math.min(xpProgress / xpForNext, 1);

  // missions: show 1 per day + extra based on streak
  const availableMissions = Math.min(1 + Math.floor(profile.streak / 3), 5);

  return (
    <SafeAreaView style={s.screen}>
      <ScrollView contentContainerStyle={s.scroll} showsVerticalScrollIndicator={false}>

        {/* Header */}
        <View style={s.header}>
          <Text style={s.title}>Perfil</Text>
          <TouchableOpacity onPress={handleSignOut} style={s.gearBtn} hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}>
            <Settings size={22} color={L.sub} strokeWidth={2} />
          </TouchableOpacity>
        </View>

        {/* Avatar + Info */}
        <View style={s.profileRow}>
          <AvatarCircle initials={initials} />
          <View style={{ flex: 1 }}>
            <Text style={s.name}>{displayName}</Text>
            <Text style={s.email}>{displayEmail}</Text>
          </View>
        </View>

        {/* Level Card */}
        <View style={s.levelCard}>
          <View style={s.levelTop}>
            <View>
              <Text style={s.levelTitle}>Nivel {profile.level}</Text>
              <Text style={s.levelSub}>{levelLabel}</Text>
            </View>
            <Text style={s.xpText}>
              {(profile.xp % 500).toLocaleString()} / {xpForNext.toLocaleString()} XP
            </Text>
          </View>
          <View style={s.progressTrack}>
            <View style={[s.progressFill, { width: `${progressRatio * 100}%` as any }]} />
          </View>
        </View>

        {/* Menu */}
        <View style={s.menuCard}>
          <MenuRow
            icon={<Trophy size={20} color="#FF9600" strokeWidth={2} />}
            label="Logros"
            sub={`${achievements}/30 desbloqueados`}
            onPress={() => router.push('/achievements')}
          />
          <MenuRow
            icon={<Swords size={20} color="#58CC02" strokeWidth={2} />}
            label="Misiones"
            sub={`${availableMissions} misiones disponibles`}
            onPress={() => {}}
          />
          <MenuRow
            icon={<Settings size={20} color="#8E8E93" strokeWidth={2} />}
            label="Configuración"
            onPress={() => router.push('/settings')}
          />
          <MenuRow
            icon={<RefreshCw size={20} color="#1CB0F6" strokeWidth={syncing ? 2.5 : 2} />}
            label="Sincronización"
            sub={lastSync ? `Última: ${lastSync}` : 'Toca para sincronizar'}
            onPress={handleSync}
            last
          />
        </View>

        {/* Sign Out */}
        <TouchableOpacity style={s.signOutBtn} onPress={handleSignOut} activeOpacity={0.85}>
          <LogOut size={18} color={Colors.error} strokeWidth={2} />
          <Text style={s.signOutText}>Cerrar sesión</Text>
        </TouchableOpacity>

      </ScrollView>
    </SafeAreaView>
  );
}

const s = StyleSheet.create({
  screen: { flex: 1, backgroundColor: L.bg },
  scroll: { paddingHorizontal: 20, paddingBottom: 40 },

  // Header
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    paddingTop: 16,
    marginBottom: 24,
    position: 'relative',
  },
  title: {
    fontFamily: 'Nunito-ExtraBold',
    fontSize: 20,
    color: L.text,
  },
  gearBtn: {
    position: 'absolute',
    right: 0,
    top: 16,
  },

  // Profile
  profileRow: {
    flexDirection: 'row',
    alignItems: 'center',
    marginBottom: 20,
  },
  name: {
    fontFamily: 'Nunito-ExtraBold',
    fontSize: 22,
    color: L.text,
    marginBottom: 3,
  },
  email: {
    fontFamily: 'Nunito-Regular',
    fontSize: 14,
    color: L.sub,
  },

  // Level card
  levelCard: {
    backgroundColor: L.card,
    borderRadius: 18,
    borderWidth: 1,
    borderColor: L.border,
    padding: 16,
    marginBottom: 12,
  },
  levelTop: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'flex-start',
    marginBottom: 10,
  },
  levelTitle: {
    fontFamily: 'Nunito-ExtraBold',
    fontSize: 17,
    color: L.text,
  },
  levelSub: {
    fontFamily: 'Nunito-Regular',
    fontSize: 13,
    color: L.sub,
    marginTop: 2,
  },
  xpText: {
    fontFamily: 'Nunito-Bold',
    fontSize: 13,
    color: L.sub,
    marginTop: 3,
  },
  progressTrack: {
    height: 10,
    backgroundColor: '#EBEBEB',
    borderRadius: 999,
    overflow: 'hidden',
  },
  progressFill: {
    height: '100%',
    borderRadius: 999,
    backgroundColor: L.accent,
  },

  // Menu
  menuCard: {
    backgroundColor: L.card,
    borderRadius: 18,
    borderWidth: 1,
    borderColor: L.border,
    overflow: 'hidden',
    marginBottom: 20,
    marginTop: 8,
  },

  // Sign out
  signOutBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    backgroundColor: L.card,
    borderRadius: 14,
    borderWidth: 1,
    borderColor: Colors.error + '40',
    paddingVertical: 14,
  },
  signOutText: {
    fontFamily: 'Nunito-Bold',
    fontSize: 15,
    color: Colors.error,
  },
});
