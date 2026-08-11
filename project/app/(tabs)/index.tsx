import { useCallback, useEffect, useState } from 'react';
import {
  View, Text, StyleSheet, ScrollView, TouchableOpacity,
  RefreshControl, Dimensions, Image,
} from 'react-native';
import { useAuth } from '@/contexts/AuthContext';
import { supabase } from '@/lib/supabase';
import { router } from 'expo-router';
import {
  Menu, Flame, Gem, Medal, Star, BookOpen,
  ChevronRight, Zap,
} from 'lucide-react-native';
import { FontSize, Spacing, Radius } from '@/constants/theme';

const { width } = Dimensions.get('window');

// ── Dark palette for this screen ──
const D = {
  bg: '#0D0F1F',
  card: '#191B30',
  cardBorder: 'rgba(255,255,255,0.07)',
  text: '#FFFFFF',
  textSoft: 'rgba(255,255,255,0.55)',
  textMuted: 'rgba(255,255,255,0.35)',
  purple: '#6C4FEE',
  purpleDark: '#5238C8',
  purpleLight: '#8B7BF5',
  purpleBanner1: '#5B3FDE',
  purpleBanner2: '#8B6CF8',
  green: '#58CC02',
  macaw: '#1CB0F6',
  fox: '#FF9600',
  cardinal: '#FF4B4B',
  bee: '#FFC800',
  tabBar: '#0D0F1F',
  tabBarBorder: 'rgba(255,255,255,0.08)',
};

interface Profile { username: string; xp: number; level: number; streak: number; }
interface RecentSession {
  id: string;
  deck_id: string;
  deck_name: string;
  deck_color: string;
  xp_earned: number;
  accuracy: number;
  created_at: string;
}

const LEVEL_LABELS: Record<number, string> = {
  1: 'Principiante', 2: 'Básico', 3: 'Elemental', 4: 'Pre-inter.',
  5: 'Intermedio', 6: 'Intermedio', 7: 'Avanzado', 8: 'Superior',
  9: 'Experto', 10: 'Maestro',
};

function timeAgo(dateStr: string): string {
  const diff = (Date.now() - new Date(dateStr).getTime()) / 1000;
  if (diff < 3600) return `Hace ${Math.floor(diff / 60)}min`;
  if (diff < 86400) return `Hace ${Math.floor(diff / 3600)}h`;
  if (diff < 172800) return 'Ayer';
  return `${Math.floor(diff / 86400)} días`;
}

const ICON_COLORS = [D.cardinal, D.green, D.macaw, D.fox, D.purple, D.bee];

function DeckIcon({ color, index }: { color: string; index: number }) {
  const c = color || ICON_COLORS[index % ICON_COLORS.length];
  return (
    <View style={[activityStyles.iconBox, { backgroundColor: c + '25', borderColor: c + '40' }]}>
      <BookOpen size={20} color={c} strokeWidth={2} />
    </View>
  );
}

export default function HomeScreen() {
  const { user } = useAuth();
  const [profile, setProfile] = useState<Profile>({ username: '', xp: 0, level: 1, streak: 0 });
  const [dueCount, setDueCount] = useState(0);
  const [recent, setRecent] = useState<RecentSession[]>([]);
  const [refreshing, setRefreshing] = useState(false);

  const load = useCallback(async () => {
    if (!user) return;
    try {
      const [profileRes, dueRes, sessionsRes] = await Promise.all([
        supabase.from('profiles').select('username, xp, level, streak').eq('id', user.id).single(),
        supabase.from('cards').select('id', { count: 'exact' }).lt('next_review', new Date().toISOString()),
        supabase
          .from('study_sessions')
          .select('id, deck_id, cards_reviewed, correct_count, xp_earned, created_at')
          .eq('user_id', user.id)
          .order('created_at', { ascending: false })
          .limit(5),
      ]);

      if (profileRes.data) setProfile(profileRes.data);
      setDueCount(dueRes.count || 0);

      if (sessionsRes.data && sessionsRes.data.length > 0) {
        const deckIds = [...new Set(sessionsRes.data.map(s => s.deck_id).filter(Boolean))];
        const { data: decks } = deckIds.length > 0
          ? await supabase.from('decks').select('id, name, color').in('id', deckIds)
          : { data: [] };
        const deckMap = Object.fromEntries((decks || []).map(d => [d.id, d]));
        setRecent(sessionsRes.data.map(s => ({
          id: s.id,
          deck_id: s.deck_id,
          deck_name: deckMap[s.deck_id]?.name || 'Mazo eliminado',
          deck_color: deckMap[s.deck_id]?.color || D.purple,
          xp_earned: s.xp_earned || Math.round((s.cards_reviewed || 0) * 10),
          accuracy: s.cards_reviewed > 0 ? Math.round((s.correct_count / s.cards_reviewed) * 100) : 0,
          created_at: s.created_at,
        })));
      }
    } catch (_) {}
    finally { setRefreshing(false); }
  }, [user]);

  useEffect(() => { load(); }, [load]);

  const xpForNext = profile.level * 1000;
  const displayName = profile.username || user?.email?.split('@')[0] || 'Estudiante';

  return (
    <View style={styles.root}>
      {/* ── Top bar ── */}
      <View style={styles.topBar}>
        <TouchableOpacity hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}>
          <Menu size={24} color={D.text} strokeWidth={2} />
        </TouchableOpacity>
        <View style={styles.topRight}>
          <View style={styles.topChip}>
            <Flame size={18} color="#FF9600" strokeWidth={2} fill="#FF9600" />
            <Text style={styles.topChipText}>{profile.streak}</Text>
          </View>
          <View style={styles.topChip}>
            <Gem size={18} color={D.macaw} strokeWidth={2} fill={D.macaw} />
            <Text style={styles.topChipText}>{profile.xp}</Text>
          </View>
        </View>
      </View>

      <ScrollView
        style={styles.scroll}
        contentContainerStyle={styles.scrollContent}
        showsVerticalScrollIndicator={false}
        refreshControl={
          <RefreshControl refreshing={refreshing} onRefresh={() => { setRefreshing(true); load(); }} tintColor={D.purpleLight} />
        }
      >
        {/* ── Greeting ── */}
        <View style={styles.greetSection}>
          <Text style={styles.greetText}>¡Hola, {displayName}! 👋</Text>
          <Text style={styles.greetSub}>Listo para aprender hoy?</Text>
        </View>

        {/* ── Stats row ── */}
        <View style={styles.statsRow}>
          <View style={styles.statCard}>
            <View style={styles.statLabelRow}>
              <Text style={styles.statLabel}>Racha</Text>
              <Flame size={14} color={D.fox} strokeWidth={2} fill={D.fox} />
            </View>
            <Text style={styles.statValue}>{profile.streak}</Text>
            <Text style={styles.statSub}>días</Text>
          </View>
          <View style={styles.statCard}>
            <View style={styles.statLabelRow}>
              <Text style={styles.statLabel}>Nivel</Text>
              <Medal size={14} color={D.purple} strokeWidth={2} />
            </View>
            <Text style={styles.statValue}>{profile.level}</Text>
            <Text style={styles.statSub}>{LEVEL_LABELS[Math.min(profile.level, 10)]}</Text>
          </View>
          <View style={styles.statCard}>
            <View style={styles.statLabelRow}>
              <Text style={styles.statLabel}>XP</Text>
              <Star size={14} color={D.bee} strokeWidth={2} fill={D.bee} />
            </View>
            <Text style={styles.statValue}>{profile.xp.toLocaleString()}</Text>
            <Text style={styles.statSub}>/ {xpForNext.toLocaleString()}</Text>
          </View>
        </View>

        {/* ── Study CTA banner ── */}
        <View style={styles.banner}>
          {/* Purple gradient via nested Views */}
          <View style={StyleSheet.absoluteFill}>
            <View style={styles.bannerGradientLeft} />
            <View style={styles.bannerGradientRight} />
          </View>

          <TouchableOpacity
            onPress={() => router.push('/(tabs)/study')}
            activeOpacity={0.9}
            style={styles.bannerLeft}
          >
            <Text style={styles.bannerTop}>Hoy tienes</Text>
            <Text style={styles.bannerCount}>{dueCount} tarjetas</Text>
            <Text style={styles.bannerSub}>para repasar</Text>
            <View style={styles.bannerBtn}>
              <Text style={styles.bannerBtnText}>Estudiar ahora</Text>
            </View>
          </TouchableOpacity>

          {/* AI Study robot mascot */}
          <TouchableOpacity
            onPress={() => router.push('/notebooks')}
            activeOpacity={0.85}
            style={styles.robotWrap}
          >
            <Image
              source={require('./assets/Gemini_Generated_Image_go4secgo4secgo4s-removebg-preview.png')}
              style={styles.robotImage}
              resizeMode="contain"
            />
          </TouchableOpacity>
        </View>

        {/* ── Recent activity ── */}
        <View style={styles.sectionHeader}>
          <Text style={styles.sectionTitle}>Actividad reciente</Text>
          <TouchableOpacity onPress={() => router.push('/(tabs)/stats')} hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}>
            <Text style={styles.seeAll}>Ver todo</Text>
          </TouchableOpacity>
        </View>

        {recent.length === 0 ? (
          <View style={styles.emptyActivity}>
            <Zap size={28} color={D.textMuted} strokeWidth={1.5} />
            <Text style={styles.emptyActivityText}>Completa tu primera sesión{'\n'}para ver tu actividad</Text>
          </View>
        ) : (
          <View style={styles.activityList}>
            {recent.map((item, i) => (
              <TouchableOpacity
                key={item.id}
                onPress={() => router.push(`/deck/${item.deck_id}`)}
                activeOpacity={0.75}
                style={styles.activityRow}
              >
                <DeckIcon color={item.deck_color} index={i} />
                <View style={styles.activityInfo}>
                  <Text style={styles.activityDeck} numberOfLines={1}>{item.deck_name}</Text>
                  <Text style={styles.activityMeta}>+{item.xp_earned} XP · {item.accuracy}% precisión</Text>
                </View>
                <Text style={[styles.activityTime, timeAgo(item.created_at) === 'Ayer' && styles.activityTimeYellow]}>
                  {timeAgo(item.created_at)}
                </Text>
              </TouchableOpacity>
            ))}
          </View>
        )}

        <View style={{ height: 90 }} />
      </ScrollView>
    </View>
  );
}

const activityStyles = StyleSheet.create({
  iconBox: {
    width: 44, height: 44, borderRadius: 12,
    justifyContent: 'center', alignItems: 'center',
    borderWidth: 1,
  },
});

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: D.bg },
  scroll: { flex: 1 },
  scrollContent: { paddingHorizontal: Spacing.lg, paddingBottom: Spacing.xxl },

  // ── Top bar ──
  topBar: {
    flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center',
    paddingHorizontal: Spacing.lg, paddingTop: 52, paddingBottom: Spacing.md,
  },
  topRight: { flexDirection: 'row', gap: Spacing.md },
  topChip: { flexDirection: 'row', alignItems: 'center', gap: 5 },
  topChipText: { fontFamily: 'Nunito-ExtraBold', fontSize: FontSize.md, fontWeight: '800', color: D.text },

  // ── Greeting ──
  greetSection: { marginTop: Spacing.md, marginBottom: Spacing.lg },
  greetText: { fontFamily: 'Nunito-ExtraBold', fontSize: 26, fontWeight: '800', color: D.text, marginBottom: 4 },
  greetSub: { fontFamily: 'Nunito-Regular', fontSize: FontSize.base, color: D.textSoft },

  // ── Stats ──
  statsRow: { flexDirection: 'row', gap: Spacing.sm, marginBottom: Spacing.lg },
  statCard: {
    flex: 1, backgroundColor: D.card, borderRadius: Radius.xl,
    borderWidth: 1.5, borderColor: D.cardBorder, padding: Spacing.md,
  },
  statLabelRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginBottom: 6 },
  statLabel: { fontFamily: 'Nunito-Regular', fontSize: FontSize.sm, color: D.textSoft },
  statValue: { fontFamily: 'Nunito-ExtraBold', fontSize: FontSize.xxl, fontWeight: '800', color: D.text, lineHeight: 36 },
  statSub: { fontFamily: 'Nunito-Regular', fontSize: FontSize.xs, color: D.textSoft, marginTop: 2 },

  // ── Banner ──
  banner: {
    borderRadius: Radius.xl, overflow: 'hidden',
    flexDirection: 'row', alignItems: 'flex-end',
    minHeight: 160, marginBottom: Spacing.xl,
    paddingLeft: Spacing.lg, paddingTop: Spacing.lg, paddingBottom: Spacing.lg,
    paddingRight: 0,
    backgroundColor: D.purpleBanner1,
  },
  bannerGradientLeft: {
    position: 'absolute', left: 0, top: 0, bottom: 0,
    width: '60%', backgroundColor: D.purpleBanner1, borderRadius: Radius.xl,
  },
  bannerGradientRight: {
    position: 'absolute', right: 0, top: 0, bottom: 0,
    width: '55%', backgroundColor: D.purpleBanner2,
    borderTopRightRadius: Radius.xl, borderBottomRightRadius: Radius.xl,
    opacity: 0.85,
  },
  bannerLeft: { flex: 1, zIndex: 1 },
  bannerTop: { fontFamily: 'Nunito-Regular', fontSize: FontSize.base, color: 'rgba(255,255,255,0.8)', marginBottom: 2 },
  bannerCount: { fontFamily: 'Nunito-ExtraBold', fontSize: 30, fontWeight: '800', color: D.text, lineHeight: 34, marginBottom: 2 },
  bannerSub: { fontFamily: 'Nunito-Regular', fontSize: FontSize.base, color: 'rgba(255,255,255,0.8)', marginBottom: Spacing.md },
  bannerBtn: {
    backgroundColor: 'rgba(255,255,255,0.18)', borderRadius: Radius.pill,
    borderWidth: 1.5, borderColor: 'rgba(255,255,255,0.4)',
    paddingHorizontal: Spacing.lg, paddingVertical: Spacing.sm, alignSelf: 'flex-start',
  },
  bannerBtnText: { fontFamily: 'Nunito-Bold', fontSize: FontSize.base, fontWeight: '700', color: D.text },

  // ── Robot mascot ──
  robotWrap: {
    width: 130, alignItems: 'center', justifyContent: 'flex-end',
    zIndex: 1, marginLeft: Spacing.sm, marginBottom: -Spacing.lg,
  },
  robotImage: { width: 130, height: 155 },

  // ── Activity ──
  sectionHeader: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: Spacing.md },
  sectionTitle: { fontFamily: 'Nunito-ExtraBold', fontSize: FontSize.lg, fontWeight: '800', color: D.text },
  seeAll: { fontFamily: 'Nunito-Bold', fontSize: FontSize.base, fontWeight: '700', color: D.macaw },
  activityList: { gap: Spacing.sm },
  activityRow: {
    flexDirection: 'row', alignItems: 'center', gap: Spacing.md,
    backgroundColor: D.card, borderRadius: Radius.xl,
    borderWidth: 1.5, borderColor: D.cardBorder, padding: Spacing.md,
  },
  activityInfo: { flex: 1 },
  activityDeck: { fontFamily: 'Nunito-Bold', fontSize: FontSize.base, fontWeight: '700', color: D.text, marginBottom: 2 },
  activityMeta: { fontFamily: 'Nunito-Regular', fontSize: FontSize.sm, color: D.textSoft },
  activityTime: { fontFamily: 'Nunito-Regular', fontSize: FontSize.sm, color: D.textSoft },
  activityTimeYellow: { color: D.bee, fontFamily: 'Nunito-Bold', fontWeight: '700' },
  emptyActivity: {
    backgroundColor: D.card, borderRadius: Radius.xl, borderWidth: 1.5, borderColor: D.cardBorder,
    padding: Spacing.xl, alignItems: 'center', gap: Spacing.sm,
  },
  emptyActivityText: { fontFamily: 'Nunito-Regular', fontSize: FontSize.base, color: D.textMuted, textAlign: 'center', lineHeight: 22 },
});
