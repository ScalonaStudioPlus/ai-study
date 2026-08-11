import { useState, useEffect, useCallback } from 'react';
import {
  View, Text, StyleSheet, ScrollView, TouchableOpacity,
  SafeAreaView, Dimensions,
} from 'react-native';
import Svg, { Path, Polyline, Defs, LinearGradient as SvgGradient, Stop, Rect, Circle } from 'react-native-svg';
import { useAuth } from '@/contexts/AuthContext';
import { supabase } from '@/lib/supabase';

const W = Dimensions.get('window').width;
const CHART_W = W - 64; // card padding 16 each side + outer 16 each

// ── Palette ──────────────────────────────────────────────────────────────────
const D = {
  bg: '#0D0F1F',
  card: '#161829',
  cardBorder: 'rgba(255,255,255,0.07)',
  text: '#FFFFFF',
  textSub: 'rgba(255,255,255,0.45)',
  tabBg: '#1E2135',
  tabActive: '#2A2F50',
  tabActiveBorder: '#5B5FEF',
  accent: '#5B5FEF',
  green: '#58CC02',
};

type Period = 'week' | 'month' | 'year';

interface Session {
  id: string;
  cards_reviewed: number;
  correct_count: number;
  duration: number;
  created_at: string;
}

// ── Helpers ───────────────────────────────────────────────────────────────────
function fmtDuration(seconds: number) {
  const h = Math.floor(seconds / 3600);
  const m = Math.round((seconds % 3600) / 60);
  if (h > 0) return `${h} h ${m} min`;
  return `${m} min`;
}

function getPctChange(curr: number, prev: number) {
  if (prev === 0) return curr > 0 ? '+100%' : null;
  const pct = Math.round(((curr - prev) / prev) * 100);
  return pct >= 0 ? `+${pct}%` : `${pct}%`;
}

function getPeriodLabel(period: Period) {
  if (period === 'week') return 'vs semana pasada';
  if (period === 'month') return 'vs mes pasado';
  return 'vs año pasado';
}

function getBuckets(period: Period, sessions: Session[]) {
  const now = new Date();
  if (period === 'week') {
    return Array.from({ length: 7 }, (_, i) => {
      const d = new Date(now);
      d.setDate(now.getDate() - (6 - i));
      const str = d.toISOString().split('T')[0];
      const day = d.toLocaleDateString('es', { weekday: 'short' }).slice(0, 3);
      const label = day.charAt(0).toUpperCase() + day.slice(1);
      const s = sessions.filter(s => s.created_at?.startsWith(str));
      return { label, duration: s.reduce((a, x) => a + (x.duration || 0), 0), cards: s.reduce((a, x) => a + (x.cards_reviewed || 0), 0) };
    });
  }
  if (period === 'month') {
    return Array.from({ length: 4 }, (_, i) => {
      const weekStart = new Date(now);
      weekStart.setDate(now.getDate() - 7 * (3 - i));
      const weekEnd = new Date(now);
      weekEnd.setDate(now.getDate() - 7 * (3 - i) + 6);
      const s = sessions.filter(s => {
        const d = new Date(s.created_at);
        return d >= weekStart && d <= weekEnd;
      });
      return {
        label: `S${i + 1}`,
        duration: s.reduce((a, x) => a + (x.duration || 0), 0),
        cards: s.reduce((a, x) => a + (x.cards_reviewed || 0), 0),
      };
    });
  }
  // year: 12 months
  return Array.from({ length: 12 }, (_, i) => {
    const target = new Date(now.getFullYear(), i, 1);
    const s = sessions.filter(s => {
      const d = new Date(s.created_at);
      return d.getFullYear() === target.getFullYear() && d.getMonth() === target.getMonth();
    });
    const label = target.toLocaleDateString('es', { month: 'short' }).slice(0, 3);
    return { label: label.charAt(0).toUpperCase() + label.slice(1), duration: s.reduce((a, x) => a + (x.duration || 0), 0), cards: s.reduce((a, x) => a + (x.cards_reviewed || 0), 0) };
  });
}

function getPrevBuckets(period: Period, sessions: Session[]) {
  const now = new Date();
  const offset = period === 'week' ? 7 : period === 'month' ? 28 : 365;
  const shifted = sessions.map(s => ({ ...s, created_at: (() => { const d = new Date(s.created_at); d.setDate(d.getDate() + offset); return d.toISOString(); })() }));
  return getBuckets(period, shifted);
}

// ── Bar Chart (purple) ─────────────────────────────────────────────────────────
function BarChart({ data, labels }: { data: number[]; labels: string[] }) {
  const BAR_H = 120;
  const max = Math.max(...data, 1);
  const count = data.length;
  const gap = 8;
  const barW = Math.max((CHART_W - gap * (count + 1)) / count, 10);

  return (
    <View>
      <Svg width={CHART_W} height={BAR_H}>
        <Defs>
          <SvgGradient id="barGrad" x1="0" y1="0" x2="0" y2="1">
            <Stop offset="0" stopColor="#7C6BF0" stopOpacity="1" />
            <Stop offset="1" stopColor="#4B3EC8" stopOpacity="0.6" />
          </SvgGradient>
        </Defs>
        {data.map((v, i) => {
          const h = Math.max((v / max) * (BAR_H - 4), v > 0 ? 6 : 2);
          const x = gap + i * (barW + gap);
          const y = BAR_H - h;
          const r = Math.min(5, barW / 2);
          return (
            <Rect
              key={i}
              x={x}
              y={y}
              width={barW}
              height={h}
              rx={r}
              ry={r}
              fill="url(#barGrad)"
              opacity={v > 0 ? 1 : 0.25}
            />
          );
        })}
      </Svg>
      <View style={bc.labels}>
        {labels.map((l, i) => <Text key={i} style={bc.label}>{l}</Text>)}
      </View>
    </View>
  );
}
const bc = StyleSheet.create({
  labels: { flexDirection: 'row', justifyContent: 'space-around', marginTop: 6 },
  label: { fontFamily: 'Nunito-Regular', fontSize: 11, color: 'rgba(255,255,255,0.4)', textAlign: 'center' },
});

// ── Line Chart (green) ────────────────────────────────────────────────────────
function LineChart({ data }: { data: number[] }) {
  const H = 100;
  const max = Math.max(...data, 1);
  const points = data.map((v, i) => {
    const x = (i / (data.length - 1)) * CHART_W;
    const y = H - Math.max((v / max) * (H - 10), 0);
    return [x, y] as [number, number];
  });

  const linePath = points.map(([x, y], i) => `${i === 0 ? 'M' : 'L'}${x},${y}`).join(' ');
  const areaPath = `${linePath} L${CHART_W},${H} L0,${H} Z`;

  return (
    <Svg width={CHART_W} height={H}>
      <Defs>
        <SvgGradient id="areaGrad" x1="0" y1="0" x2="0" y2="1">
          <Stop offset="0" stopColor="#58CC02" stopOpacity="0.35" />
          <Stop offset="1" stopColor="#58CC02" stopOpacity="0" />
        </SvgGradient>
      </Defs>
      <Path d={areaPath} fill="url(#areaGrad)" />
      <Path d={linePath} fill="none" stroke="#58CC02" strokeWidth={2.5} strokeLinecap="round" strokeLinejoin="round" />
      {points.map(([x, y], i) => (
        <Circle key={i} cx={x} cy={y} r={3.5} fill="#58CC02" />
      ))}
    </Svg>
  );
}

// ── Main Component ────────────────────────────────────────────────────────────
export default function StatsScreen() {
  const { user } = useAuth();
  const [period, setPeriod] = useState<Period>('week');
  const [sessions, setSessions] = useState<Session[]>([]);
  const [loading, setLoading] = useState(true);

  const loadData = useCallback(async () => {
    if (!user) return;
    setLoading(true);
    try {
      const { data } = await supabase
        .from('study_sessions')
        .select('*')
        .eq('user_id', user.id)
        .order('created_at', { ascending: true });
      setSessions(data || []);
    } catch (_) {}
    setLoading(false);
  }, [user]);

  useEffect(() => { loadData(); }, [loadData]);

  const buckets = getBuckets(period, sessions);
  const prevBuckets = getPrevBuckets(period, sessions);

  const totalDuration = buckets.reduce((a, b) => a + b.duration, 0);
  const prevDuration = prevBuckets.reduce((a, b) => a + b.duration, 0);
  const totalCards = buckets.reduce((a, b) => a + b.cards, 0);
  const prevCards = prevBuckets.reduce((a, b) => a + b.cards, 0);

  const durationPct = getPctChange(totalDuration, prevDuration);
  const cardsPct = getPctChange(totalCards, prevCards);

  const periodLabel = getPeriodLabel(period);
  const barLabels = buckets.map(b => b.label);
  const durData = buckets.map(b => b.duration);
  const cardData = buckets.map(b => b.cards);

  return (
    <SafeAreaView style={s.screen}>
      <ScrollView contentContainerStyle={s.scroll} showsVerticalScrollIndicator={false}>
        {/* Header */}
        <Text style={s.title}>Estadísticas</Text>

        {/* Period Tabs */}
        <View style={s.tabs}>
          {(['week', 'month', 'year'] as Period[]).map(p => {
            const active = period === p;
            const label = p === 'week' ? 'Semana' : p === 'month' ? 'Mes' : 'Año';
            return (
              <TouchableOpacity
                key={p}
                onPress={() => setPeriod(p)}
                style={[s.tab, active && s.tabActive]}
                activeOpacity={0.8}
              >
                <Text style={[s.tabText, active && s.tabTextActive]}>{label}</Text>
              </TouchableOpacity>
            );
          })}
        </View>

        {/* Study Time Card */}
        <View style={s.card}>
          <Text style={s.cardTitle}>Tiempo de estudio</Text>
          <Text style={s.cardValue}>{fmtDuration(totalDuration)}</Text>
          {durationPct && (
            <Text style={[s.cardChange, { color: durationPct.startsWith('+') ? D.green : '#FF4B4B' }]}>
              {durationPct} {periodLabel}
            </Text>
          )}
          <View style={s.chartWrap}>
            <BarChart data={durData} labels={barLabels} />
          </View>
        </View>

        {/* Cards Reviewed Card */}
        <View style={s.card}>
          <Text style={s.cardTitle}>Tarjetas revisadas</Text>
          <Text style={s.cardValue}>{totalCards}</Text>
          {cardsPct && (
            <Text style={[s.cardChange, { color: cardsPct.startsWith('+') ? D.green : '#FF4B4B' }]}>
              {cardsPct} {periodLabel}
            </Text>
          )}
          <View style={s.chartWrap}>
            <LineChart data={cardData} />
          </View>
        </View>
      </ScrollView>
    </SafeAreaView>
  );
}

const s = StyleSheet.create({
  screen: { flex: 1, backgroundColor: D.bg },
  scroll: { paddingHorizontal: 16, paddingBottom: 32, paddingTop: 20 },

  title: {
    fontFamily: 'Nunito-ExtraBold',
    fontSize: 24,
    color: D.text,
    textAlign: 'center',
    marginBottom: 20,
  },

  tabs: {
    flexDirection: 'row',
    backgroundColor: D.tabBg,
    borderRadius: 12,
    padding: 4,
    marginBottom: 20,
  },
  tab: {
    flex: 1,
    paddingVertical: 10,
    alignItems: 'center',
    borderRadius: 10,
    borderWidth: 1.5,
    borderColor: 'transparent',
  },
  tabActive: {
    backgroundColor: D.tabActive,
    borderColor: D.tabActiveBorder,
  },
  tabText: {
    fontFamily: 'Nunito-Bold',
    fontSize: 14,
    color: D.textSub,
  },
  tabTextActive: {
    color: D.text,
  },

  card: {
    backgroundColor: D.card,
    borderRadius: 20,
    borderWidth: 1,
    borderColor: D.cardBorder,
    padding: 20,
    marginBottom: 16,
  },
  cardTitle: {
    fontFamily: 'Nunito-Regular',
    fontSize: 14,
    color: D.textSub,
    marginBottom: 4,
  },
  cardValue: {
    fontFamily: 'Nunito-ExtraBold',
    fontSize: 34,
    color: D.text,
    marginBottom: 4,
  },
  cardChange: {
    fontFamily: 'Nunito-Bold',
    fontSize: 13,
    marginBottom: 16,
  },
  chartWrap: {
    overflow: 'hidden',
  },
});
