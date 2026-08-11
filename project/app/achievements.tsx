import { useState, useEffect, useCallback } from 'react';
import {
  View, Text, StyleSheet, ScrollView, TouchableOpacity,
  SafeAreaView,
} from 'react-native';
import { ArrowLeft, Check, Lock, Star, Trophy, BookOpen, Compass, Target, Flame, Zap, Clock, Brain } from 'lucide-react-native';
import { router } from 'expo-router';
import { useAuth } from '@/contexts/AuthContext';
import { supabase } from '@/lib/supabase';

// ── Palette ──────────────────────────────────────────────────────────────────
const D = {
  bg: '#0D0F1F',
  card: '#161829',
  border: 'rgba(255,255,255,0.07)',
  text: '#FFFFFF',
  sub: 'rgba(255,255,255,0.45)',
  tabActive: '#5B5FEF',
  green: '#58CC02',
  orange: '#FF9600',
  red: '#FF4B4B',
  blue: '#1CB0F6',
  purple: '#CE82FF',
};

// ── Achievement definitions ──────────────────────────────────────────────────
interface AchievementDef {
  id: string;
  title: string;
  description: string;
  icon: React.ReactNode;
  iconBg: string;
  goal: number;
  unit: string;
  formatValue?: (v: number) => string;
  formatGoal?: (v: number) => string;
}

const ACHIEVEMENTS: AchievementDef[] = [
  {
    id: 'primera_semana',
    title: 'Primera Semana',
    description: 'Estudia 7 días consecutivos',
    icon: <Star size={20} color="#FF9600" strokeWidth={2} fill="#FF9600" />,
    iconBg: '#D97706',
    goal: 7,
    unit: 'días',
  },
  {
    id: 'maratonista',
    title: 'Maratonista',
    description: 'Estudia 10 horas en total',
    icon: <Trophy size={20} color="#FFC800" strokeWidth={2} />,
    iconBg: '#B45309',
    goal: 36000,
    unit: 'h',
    formatValue: (v) => `${(v / 3600).toFixed(1)}`,
    formatGoal: (v) => `${v / 3600}`,
  },
  {
    id: 'maestro',
    title: 'Maestro del Conocimiento',
    description: 'Aprende 1000 tarjetas',
    icon: <Brain size={20} color="#FFFFFF" strokeWidth={2} />,
    iconBg: '#9333EA',
    goal: 1000,
    unit: '',
    formatGoal: () => '1000',
  },
  {
    id: 'explorador',
    title: 'Explorador',
    description: 'Crea tu primer mazo',
    icon: <Compass size={20} color="#58CC02" strokeWidth={2} />,
    iconBg: '#16A34A',
    goal: 1,
    unit: '',
  },
  {
    id: 'perfeccionista',
    title: 'Perfeccionista',
    description: 'Alcanza 98% de precisión',
    icon: <Target size={20} color="#AFAFAF" strokeWidth={2} />,
    iconBg: '#374151',
    goal: 98,
    unit: '%',
    formatValue: (v) => `${Math.round(v)}`,
  },
  {
    id: 'racha_fuego',
    title: 'En Llamas',
    description: 'Mantén una racha de 30 días',
    icon: <Flame size={20} color="#FF4B4B" strokeWidth={2} />,
    iconBg: '#B91C1C',
    goal: 30,
    unit: 'días',
  },
  {
    id: 'xp_milestone',
    title: 'Coleccionista de XP',
    description: 'Acumula 5000 XP en total',
    icon: <Zap size={20} color="#FFC800" strokeWidth={2} />,
    iconBg: '#0369A1',
    goal: 5000,
    unit: ' XP',
  },
  {
    id: 'velocidad',
    title: 'Velocista',
    description: 'Completa 20 sesiones de estudio',
    icon: <Clock size={20} color="#1CB0F6" strokeWidth={2} />,
    iconBg: '#0E7490',
    goal: 20,
    unit: ' sesiones',
  },
];

// ── Progress bar ──────────────────────────────────────────────────────────────
function ProgressBar({ ratio, color }: { ratio: number; color: string }) {
  return (
    <View style={pb.track}>
      <View style={[pb.fill, { width: `${Math.min(ratio, 1) * 100}%` as any, backgroundColor: color }]} />
    </View>
  );
}
const pb = StyleSheet.create({
  track: { height: 8, backgroundColor: 'rgba(255,255,255,0.1)', borderRadius: 999, overflow: 'hidden', flex: 1 },
  fill: { height: '100%', borderRadius: 999 },
});

type FilterTab = 'all' | 'unlocked' | 'locked';

interface AchievementWithProgress {
  def: AchievementDef;
  value: number;
  unlocked: boolean;
}

export default function AchievementsScreen() {
  const { user } = useAuth();
  const [tab, setTab] = useState<FilterTab>('all');
  const [items, setItems] = useState<AchievementWithProgress[]>([]);
  const [loading, setLoading] = useState(true);

  const loadData = useCallback(async () => {
    if (!user) return;
    setLoading(true);
    try {
      const [profileRes, sessionsRes, decksRes] = await Promise.all([
        supabase.from('profiles').select('streak, best_streak, xp').eq('id', user.id).maybeSingle(),
        supabase.from('study_sessions').select('cards_reviewed, correct_count, duration').eq('user_id', user.id),
        supabase.from('decks').select('id', { count: 'exact', head: true }).eq('user_id', user.id),
      ]);

      const profile = profileRes.data;
      const sessions = sessionsRes.data || [];
      const deckCount = decksRes.count || 0;

      const totalDuration = sessions.reduce((a, s) => a + (s.duration || 0), 0);
      const totalCards = sessions.reduce((a, s) => a + (s.cards_reviewed || 0), 0);
      const totalCorrect = sessions.reduce((a, s) => a + (s.correct_count || 0), 0);
      const accuracy = totalCards > 0 ? (totalCorrect / totalCards) * 100 : 0;
      const streak = profile?.best_streak || profile?.streak || 0;
      const xp = profile?.xp || 0;
      const sessionCount = sessions.length;

      const values: Record<string, number> = {
        primera_semana: streak,
        maratonista: totalDuration,
        maestro: totalCards,
        explorador: deckCount,
        perfeccionista: accuracy,
        racha_fuego: streak,
        xp_milestone: xp,
        velocidad: sessionCount,
      };

      const result = ACHIEVEMENTS.map((def) => {
        const value = values[def.id] ?? 0;
        return { def, value, unlocked: value >= def.goal };
      });

      setItems(result);
    } catch (_) {}
    setLoading(false);
  }, [user]);

  useEffect(() => { loadData(); }, [loadData]);

  const filtered = items.filter((item) => {
    if (tab === 'unlocked') return item.unlocked;
    if (tab === 'locked') return !item.unlocked;
    return true;
  });

  const unlockedCount = items.filter(i => i.unlocked).length;

  return (
    <SafeAreaView style={s.screen}>
      {/* Header */}
      <View style={s.header}>
        <TouchableOpacity onPress={() => router.back()} style={s.backBtn} hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}>
          <ArrowLeft size={22} color={D.text} strokeWidth={2.5} />
        </TouchableOpacity>
        <Text style={s.title}>Logros</Text>
        <View style={s.backBtn} />
      </View>

      {/* Tabs */}
      <View style={s.tabRow}>
        {([['all', 'Todos'], ['unlocked', 'Desbloqueados'], ['locked', 'Bloqueados']] as [FilterTab, string][]).map(([key, label]) => (
          <TouchableOpacity key={key} style={s.tabBtn} onPress={() => setTab(key)} activeOpacity={0.8}>
            <Text style={[s.tabText, tab === key && s.tabTextActive]}>{label}</Text>
            {tab === key && <View style={s.tabUnderline} />}
          </TouchableOpacity>
        ))}
      </View>

      {/* Summary */}
      <Text style={s.summary}>{unlockedCount} / {ACHIEVEMENTS.length} desbloqueados</Text>

      <ScrollView contentContainerStyle={s.scroll} showsVerticalScrollIndicator={false}>
        {filtered.map(({ def, value, unlocked }) => {
          const ratio = Math.min(value / def.goal, 1);
          const displayValue = def.formatValue ? def.formatValue(value) : String(Math.round(value));
          const displayGoal = def.formatGoal ? def.formatGoal(def.goal) : String(def.goal);
          const isInProgress = !unlocked && value > 0;
          const barColor = ratio > 0.6 ? D.green : D.orange;

          return (
            <View key={def.id} style={[s.card, unlocked && s.cardUnlocked]}>
              {/* Icon */}
              <View style={[s.iconBox, { backgroundColor: def.iconBg }]}>
                {def.icon}
              </View>

              {/* Content */}
              <View style={s.content}>
                <View style={s.topRow}>
                  <Text style={[s.achTitle, !unlocked && !isInProgress && s.achTitleLocked]}>
                    {def.title}
                  </Text>
                  {unlocked && (
                    <View style={s.checkCircle}>
                      <Check size={14} color="#FFF" strokeWidth={3} />
                    </View>
                  )}
                  {!unlocked && !isInProgress && (
                    <View style={s.lockCircle}>
                      <Lock size={14} color={D.sub} strokeWidth={2} />
                    </View>
                  )}
                </View>

                <Text style={s.achDesc}>{def.description}</Text>

                {unlocked && (
                  <Text style={s.unlockedLabel}>Desbloqueado</Text>
                )}

                {!unlocked && isInProgress && (
                  <View style={s.progressRow}>
                    <ProgressBar ratio={ratio} color={barColor} />
                    <Text style={s.progressLabel}>{displayValue} / {displayGoal}{def.unit}</Text>
                  </View>
                )}

                {!unlocked && !isInProgress && (
                  <Text style={s.lockedLabel}>Bloqueado</Text>
                )}
              </View>
            </View>
          );
        })}

        {filtered.length === 0 && !loading && (
          <View style={s.empty}>
            <Trophy size={40} color={D.sub} strokeWidth={1.5} />
            <Text style={s.emptyText}>
              {tab === 'unlocked' ? 'Aún no has desbloqueado logros' : 'No hay logros bloqueados'}
            </Text>
          </View>
        )}
      </ScrollView>
    </SafeAreaView>
  );
}

const s = StyleSheet.create({
  screen: { flex: 1, backgroundColor: D.bg },

  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 20,
    paddingTop: 16,
    paddingBottom: 8,
  },
  backBtn: { width: 32 },
  title: { fontFamily: 'Nunito-ExtraBold', fontSize: 20, color: D.text },

  tabRow: {
    flexDirection: 'row',
    paddingHorizontal: 20,
    borderBottomWidth: 1,
    borderBottomColor: D.border,
    marginBottom: 4,
  },
  tabBtn: { marginRight: 24, paddingVertical: 12, alignItems: 'center' },
  tabText: { fontFamily: 'Nunito-Bold', fontSize: 14, color: D.sub },
  tabTextActive: { color: D.text },
  tabUnderline: { position: 'absolute', bottom: 0, left: 0, right: 0, height: 2, backgroundColor: D.tabActive, borderRadius: 999 },

  summary: {
    fontFamily: 'Nunito-Regular',
    fontSize: 13,
    color: D.sub,
    paddingHorizontal: 20,
    paddingTop: 8,
    paddingBottom: 4,
  },

  scroll: { paddingHorizontal: 16, paddingTop: 8, paddingBottom: 32, gap: 10 },

  card: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    backgroundColor: D.card,
    borderRadius: 16,
    borderWidth: 1,
    borderColor: D.border,
    padding: 16,
    gap: 14,
  },
  cardUnlocked: {
    borderColor: 'rgba(88,204,2,0.2)',
  },

  iconBox: {
    width: 48,
    height: 48,
    borderRadius: 14,
    justifyContent: 'center',
    alignItems: 'center',
    flexShrink: 0,
  },

  content: { flex: 1 },

  topRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 3,
  },
  achTitle: {
    fontFamily: 'Nunito-ExtraBold',
    fontSize: 15,
    color: D.text,
    flex: 1,
    marginRight: 8,
  },
  achTitleLocked: { color: 'rgba(255,255,255,0.55)' },
  achDesc: {
    fontFamily: 'Nunito-Regular',
    fontSize: 13,
    color: D.sub,
    marginBottom: 6,
  },

  unlockedLabel: {
    fontFamily: 'Nunito-Bold',
    fontSize: 13,
    color: '#58CC02',
  },
  lockedLabel: {
    fontFamily: 'Nunito-Regular',
    fontSize: 13,
    color: D.sub,
  },

  progressRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    marginTop: 2,
  },
  progressLabel: {
    fontFamily: 'Nunito-Bold',
    fontSize: 12,
    color: D.sub,
    flexShrink: 0,
  },

  checkCircle: {
    width: 28,
    height: 28,
    borderRadius: 14,
    backgroundColor: '#58CC02',
    justifyContent: 'center',
    alignItems: 'center',
  },
  lockCircle: {
    width: 28,
    height: 28,
    borderRadius: 14,
    backgroundColor: 'rgba(255,255,255,0.08)',
    justifyContent: 'center',
    alignItems: 'center',
  },

  empty: { alignItems: 'center', paddingTop: 60, gap: 16 },
  emptyText: { fontFamily: 'Nunito-Regular', fontSize: 15, color: D.sub, textAlign: 'center' },
});
