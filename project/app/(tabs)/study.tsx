import { useState, useEffect, useCallback } from 'react';
import { View, Text, StyleSheet, ScrollView, TouchableOpacity } from 'react-native';
import { LinearGradient } from 'expo-linear-gradient';
import { useTheme } from '@/contexts/ThemeContext';
import { useAuth } from '@/contexts/AuthContext';
import { Colors, Spacing, Radius, FontSize, FontWeight } from '@/constants/theme';
import { GraduationCap, Brain, Clock, ChevronRight, Flame } from 'lucide-react-native';
import { supabase } from '@/lib/supabase';
import { router } from 'expo-router';

interface Deck {
  id: string;
  name: string;
  color: string;
  card_count: number;
}

interface DueCard {
  deck_id: string;
  count: number;
}

export default function StudyScreen() {
  const { theme } = useTheme();
  const { user } = useAuth();
  const [decks, setDecks] = useState<Deck[]>([]);
  const [dueCards, setDueCards] = useState<DueCard[]>([]);
  const [loading, setLoading] = useState(true);

  const loadData = useCallback(async () => {
    if (!user) return;
    try {
      const { data: decksData } = await supabase
        .from('decks')
        .select('id, name, color, card_count')
        .eq('user_id', user.id)
        .order('updated_at', { ascending: false });
      setDecks(decksData || []);

      const { data: dueData } = await supabase
        .from('cards')
        .select('deck_id')
        .lt('next_review', new Date().toISOString());
      
      if (dueData) {
        const counts: Record<string, number> = {};
        dueData.forEach(c => { counts[c.deck_id] = (counts[c.deck_id] || 0) + 1; });
        setDueCards(Object.entries(counts).map(([deck_id, count]) => ({ deck_id, count })));
      }
    } catch (e) {
      // tables might not exist
    } finally {
      setLoading(false);
    }
  }, [user]);

  useEffect(() => { loadData(); }, [loadData]);

  const totalDue = dueCards.reduce((sum, d) => sum + d.count, 0);

  return (
    <ScrollView style={[styles.container, { backgroundColor: theme.background }]}>
      <View style={styles.header}>
        <Text style={[styles.title, { color: theme.text }]}>Estudiar</Text>
        <Text style={[styles.subtitle, { color: theme.textSecondary }]}>Repasa tus tarjetas con repetición espaciada</Text>
      </View>

      {/* Due Cards Summary */}
      <TouchableOpacity
        onPress={() => totalDue > 0 && router.push('/study-session')}
        disabled={totalDue === 0}
        style={styles.summaryWrapper}
      >
        <LinearGradient
          colors={totalDue > 0 ? Colors.gradientStudy : ['#374151', '#1F2937']}
          style={styles.summaryCard}
        >
          <View style={styles.summaryIcon}>
            <Flame size={28} color="#FFFFFF" strokeWidth={2} />
          </View>
          <View style={styles.summaryInfo}>
            <Text style={styles.summaryCount}>{totalDue}</Text>
            <Text style={styles.summaryLabel}>{totalDue === 1 ? 'tarjeta pendiente' : 'tarjetas pendientes'}</Text>
          </View>
          {totalDue > 0 && (
            <View style={styles.summaryCta}>
              <Text style={styles.summaryCtaText}>Estudiar</Text>
              <ChevronRight size={20} color="#FFFFFF" strokeWidth={2} />
            </View>
          )}
        </LinearGradient>
      </TouchableOpacity>

      {/* Deck List */}
      <Text style={[styles.sectionTitle, { color: theme.text }]}>Estudiar por mazo</Text>
      {decks.length === 0 && !loading ? (
        <View style={[styles.emptyState, { backgroundColor: theme.surface, borderColor: theme.surfaceBorder }]}>
          <GraduationCap size={40} color={theme.textMuted} strokeWidth={1.5} />
          <Text style={[styles.emptyTitle, { color: theme.text }]}>No hay mazos para estudiar</Text>
          <Text style={[styles.emptySubtitle, { color: theme.textMuted }]}>Crea un mazo y añade tarjetas para empezar</Text>
        </View>
      ) : (
        <View style={styles.deckList}>
          {decks.map((deck) => {
            const due = dueCards.find(d => d.deck_id === deck.id)?.count || 0;
            return (
              <TouchableOpacity
                key={deck.id}
                onPress={() => router.push(`/study-session?deckId=${deck.id}`)}
                style={[styles.deckCard, { backgroundColor: theme.surface, borderColor: theme.surfaceBorder }]}
              >
                <View style={[styles.deckIcon, { backgroundColor: (deck.color || Colors.primary500) + '20' }]}>
                  <Brain size={20} color={deck.color || Colors.primary400} strokeWidth={2} />
                </View>
                <View style={styles.deckInfo}>
                  <Text style={[styles.deckName, { color: theme.text }]} numberOfLines={1}>{deck.name}</Text>
                  <Text style={[styles.deckMeta, { color: theme.textMuted }]}>
                    {deck.card_count} tarjetas{due > 0 ? ` · ${due} pendientes` : ''}
                  </Text>
                </View>
                {due > 0 ? (
                  <View style={styles.dueBadge}>
                    <Text style={styles.dueBadgeText}>{due}</Text>
                  </View>
                ) : (
                  <ChevronRight size={20} color={theme.textMuted} strokeWidth={2} />
                )}
              </TouchableOpacity>
            );
          })}
        </View>
      )}
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, paddingTop: 60, paddingHorizontal: Spacing.lg },
  header: { marginBottom: Spacing.lg },
  title: { fontFamily: 'Nunito-ExtraBold', fontSize: FontSize.xxl, fontWeight: FontWeight.bold, marginBottom: 4 },
  subtitle: { fontFamily: 'Nunito-Regular', fontSize: FontSize.base },
  summaryWrapper: { marginBottom: Spacing.xl },
  summaryCard: { borderRadius: Radius.xl, padding: Spacing.lg, flexDirection: 'row', alignItems: 'center' },
  summaryIcon: { width: 56, height: 56, borderRadius: Radius.lg, backgroundColor: 'rgba(255,255,255,0.15)', justifyContent: 'center', alignItems: 'center', marginRight: Spacing.md },
  summaryInfo: { flex: 1 },
  summaryCount: { color: '#FFFFFF', fontFamily: 'Nunito-ExtraBold', fontSize: FontSize.display, fontWeight: FontWeight.bold },
  summaryLabel: { color: 'rgba(255,255,255,0.8)', fontFamily: 'Nunito-Regular', fontSize: FontSize.sm },
  summaryCta: { flexDirection: 'row', alignItems: 'center', gap: 2 },
  summaryCtaText: { color: '#FFFFFF', fontFamily: 'Nunito-Bold', fontSize: FontSize.base, fontWeight: FontWeight.semibold },
  sectionTitle: { fontFamily: 'Nunito-Bold', fontSize: FontSize.lg, fontWeight: FontWeight.semibold, marginBottom: Spacing.md },
  emptyState: { borderRadius: Radius.lg, padding: Spacing.xl, alignItems: 'center', gap: Spacing.sm, borderWidth: 1 },
  emptyTitle: { fontFamily: 'Nunito-Bold', fontSize: FontSize.md, fontWeight: FontWeight.semibold },
  emptySubtitle: { fontFamily: 'Nunito-Regular', fontSize: FontSize.sm, textAlign: 'center' },
  deckList: { gap: Spacing.sm, marginBottom: Spacing.xl },
  deckCard: { flexDirection: 'row', alignItems: 'center', borderRadius: Radius.lg, padding: Spacing.md, borderWidth: 1 },
  deckIcon: { width: 44, height: 44, borderRadius: Radius.md, justifyContent: 'center', alignItems: 'center', marginRight: Spacing.md },
  deckInfo: { flex: 1 },
  deckName: { fontFamily: 'Nunito-Bold', fontSize: FontSize.base, fontWeight: FontWeight.semibold, marginBottom: 2 },
  deckMeta: { fontFamily: 'Nunito-Regular', fontSize: FontSize.sm },
  dueBadge: { backgroundColor: Colors.primary500, borderRadius: Radius.full, paddingHorizontal: Spacing.md, paddingVertical: Spacing.xs, minWidth: 28, alignItems: 'center' },
  dueBadgeText: { color: '#FFFFFF', fontFamily: 'Nunito-ExtraBold', fontSize: FontSize.sm, fontWeight: FontWeight.bold },
});
