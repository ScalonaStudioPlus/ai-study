import { useState, useEffect, useCallback } from 'react';
import {
  View, Text, StyleSheet, ScrollView, TouchableOpacity,
  Modal, TextInput, Alert,
} from 'react-native';
import { useLocalSearchParams, router } from 'expo-router';
import { Spacing, FontSize } from '@/constants/theme';
import {
  ChevronLeft, Heart, MoreVertical, ChevronRight,
  Plus, Pencil, BarChart3, X, Sparkles,
  Trash2, RotateCcw,
} from 'lucide-react-native';
import { supabase } from '@/lib/supabase';
import { useAuth } from '@/contexts/AuthContext';

// ── Palette ──
const L = {
  bg: '#F2F2F7',
  card: '#FFFFFF',
  text: '#1C1C1E',
  textSub: '#8E8E93',
  textMuted: '#AEAEB2',
  primary: '#5B3FDE',
  primarySoft: '#EDE9FF',
  divider: '#E5E7EB',
  red: '#EF4444',
  green: '#22C55E',
  orange: '#F59E0B',
  progressTrack: '#E5E5EA',
};

const EMOJIS = [
  '🧠','📚','🔬','⚗️','🧬','🫀','🫁','🏥','✈️','🌍',
  '🗣️','💻','📊','📐','🔢','🎨','🎵','🏋️','⚽','🍎',
  '🐍','☕','🦋','🌿','🔭','⚡','🏛️','📜','🎯','🌎',
];

interface DeckData {
  id: string; name: string; description: string | null;
  color: string; icon: string; card_count: number; favorites: boolean;
}
interface CardRow {
  id: string; state: number; next_review: string | null; last_review: string | null;
}

function ProgressBar({ percent }: { percent: number }) {
  return (
    <View style={pbStyles.track}>
      <View style={[pbStyles.fill, { width: `${Math.min(Math.max(percent, 0), 100)}%` }]} />
    </View>
  );
}
const pbStyles = StyleSheet.create({
  track: { flex: 1, height: 10, backgroundColor: L.progressTrack, borderRadius: 5, overflow: 'hidden' },
  fill: { height: '100%', backgroundColor: L.primary, borderRadius: 5 },
});

export default function DeckDetailScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const { user } = useAuth();

  const [deck, setDeck] = useState<DeckData | null>(null);
  const [cards, setCards] = useState<CardRow[]>([]);
  const [loading, setLoading] = useState(true);

  // Modals
  const [editDeckModal, setEditDeckModal] = useState(false);
  const [menuModal, setMenuModal] = useState(false);

  // Edit deck form
  const [deckName, setDeckName] = useState('');
  const [deckDesc, setDeckDesc] = useState('');
  const [deckIcon, setDeckIcon] = useState('🧠');

  // ── Stats ──
  const now = new Date();
  const newCards = cards.filter(c => c.state === 0 || !c.last_review).length;
  const dueCards = cards.filter(c => c.state !== 0 && c.next_review && new Date(c.next_review) <= now).length;
  const masteredCards = cards.filter(c => c.state === 2).length;
  const total = deck?.card_count || cards.length;
  const progressPct = total > 0 ? Math.round((masteredCards / total) * 100) : 0;

  const loadData = useCallback(async () => {
    if (!id) return;
    try {
      const [deckRes, cardsRes] = await Promise.all([
        supabase.from('decks').select('*').eq('id', id).maybeSingle(),
        supabase.from('cards').select('id, state, next_review, last_review').eq('deck_id', id),
      ]);
      if (deckRes.data) setDeck(deckRes.data);
      if (cardsRes.data) setCards(cardsRes.data);
    } finally {
      setLoading(false);
    }
  }, [id]);

  useEffect(() => { loadData(); }, [loadData]);

  // ── Deck actions ──
  const openEditDeck = () => {
    if (!deck) return;
    setDeckName(deck.name); setDeckDesc(deck.description || ''); setDeckIcon(deck.icon || '🧠');
    setMenuModal(false); setEditDeckModal(true);
  };

  const saveEditDeck = async () => {
    if (!deckName.trim()) return;
    await supabase.from('decks').update({ name: deckName.trim(), description: deckDesc.trim(), icon: deckIcon }).eq('id', id);
    setEditDeckModal(false); loadData();
  };

  const toggleFavorite = async () => {
    if (!deck) return;
    await supabase.from('decks').update({ favorites: !deck.favorites }).eq('id', id);
    loadData();
  };

  const deleteDeck = () => {
    Alert.alert('Eliminar mazo', `¿Eliminar "${deck?.name}" y todas sus tarjetas? Esta acción no se puede deshacer.`, [
      { text: 'Cancelar', style: 'cancel' },
      { text: 'Eliminar', style: 'destructive', onPress: async () => {
        await supabase.from('decks').delete().eq('id', id);
        router.back();
      }},
    ]);
  };

  const resetProgress = () => {
    Alert.alert('Reiniciar progreso', '¿Reiniciar el progreso de todas las tarjetas a "nuevas"?', [
      { text: 'Cancelar', style: 'cancel' },
      { text: 'Reiniciar', style: 'destructive', onPress: async () => {
        await supabase.from('cards').update({ state: 0, last_review: null, next_review: null, stability: 0, difficulty: 0 }).eq('deck_id', id);
        setMenuModal(false); loadData();
      }},
    ]);
  };

  const iconBg = deck?.color ? deck.color + '20' : '#F5F5FF';

  return (
    <View style={styles.root}>
      {/* ── Header ── */}
      <View style={styles.header}>
        <TouchableOpacity onPress={() => router.back()} hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }} style={styles.headerBtn}>
          <ChevronLeft size={24} color={L.text} strokeWidth={2.5} />
        </TouchableOpacity>
        <Text style={styles.headerTitle} numberOfLines={1}>{deck?.name || 'Mazo'}</Text>
        <View style={styles.headerRight}>
          <TouchableOpacity onPress={toggleFavorite} hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }} style={styles.headerBtn}>
            <Heart size={22} color={deck?.favorites ? L.red : L.textSub} strokeWidth={2} fill={deck?.favorites ? L.red : 'none'} />
          </TouchableOpacity>
          <TouchableOpacity onPress={() => setMenuModal(true)} hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }} style={styles.headerBtn}>
            <MoreVertical size={22} color={L.text} strokeWidth={2} />
          </TouchableOpacity>
        </View>
      </View>

      <ScrollView showsVerticalScrollIndicator={false} contentContainerStyle={styles.scroll}>
        {/* ── Hero ── */}
        <View style={styles.heroSection}>
          <View style={[styles.heroBox, { backgroundColor: iconBg }]}>
            <Text style={styles.heroEmoji}>{deck?.icon || '🧠'}</Text>
          </View>
        </View>

        {/* ── Progress ── */}
        <View style={styles.section}>
          <Text style={styles.sectionTitle}>Progreso del mazo</Text>
          <View style={styles.progressRow}>
            <ProgressBar percent={progressPct} />
            <Text style={styles.progressPct}>{progressPct}%</Text>
          </View>
          <Text style={styles.progressLabel}>{masteredCards} / {total} tarjetas aprendidas</Text>
        </View>

        {/* ── Stats ── */}
        <View style={styles.statsCard}>
          <View style={styles.statCol}>
            <Text style={styles.statLabel}>Nuevas</Text>
            <Text style={styles.statValue}>{newCards}</Text>
          </View>
          <View style={styles.statDivider} />
          <View style={styles.statCol}>
            <Text style={styles.statLabel}>Para repasar</Text>
            <Text style={[styles.statValue, { color: L.orange }]}>{dueCards}</Text>
          </View>
          <View style={styles.statDivider} />
          <View style={styles.statCol}>
            <Text style={styles.statLabel}>Dominadas</Text>
            <Text style={[styles.statValue, { color: L.green }]}>{masteredCards}</Text>
          </View>
        </View>

        {/* ── Study button ── */}
        <TouchableOpacity
          onPress={() => router.push(`/study-session?deckId=${id}`)}
          activeOpacity={0.85}
          style={[styles.studyBtn, cards.length === 0 && styles.studyBtnDisabled]}
          disabled={cards.length === 0}
        >
          <Text style={styles.studyBtnText}>Estudiar mazo</Text>
        </TouchableOpacity>

        {/* ── Quick actions ── */}
        <Text style={styles.actionsTitle}>Acciones rápidas</Text>
        <View style={styles.actionsCard}>
          {[
            { icon: <Plus size={20} color={L.primary} strokeWidth={2} />, label: 'Agregar tarjeta', onPress: () => router.push(`/add-card?deckId=${id}`) },
            { icon: <Sparkles size={20} color={L.primary} strokeWidth={2} />, label: 'Importar contenido', onPress: () => router.push(`/import?deckId=${id}`) },
            { icon: <Pencil size={20} color={L.primary} strokeWidth={2} />, label: 'Editar mazo', onPress: openEditDeck },
            { icon: <BarChart3 size={20} color={L.primary} strokeWidth={2} />, label: 'Estadísticas del mazo', onPress: () => router.push('/(tabs)/stats') },
          ].map((item, i, arr) => (
            <View key={i}>
              <TouchableOpacity onPress={item.onPress} activeOpacity={0.7} style={styles.actionRow}>
                <View style={styles.actionIcon}>{item.icon}</View>
                <Text style={styles.actionLabel}>{item.label}</Text>
                <ChevronRight size={18} color={L.textMuted} strokeWidth={2} />
              </TouchableOpacity>
              {i < arr.length - 1 && <View style={styles.actionDivider} />}
            </View>
          ))}
        </View>

        <View style={{ height: 100 }} />
      </ScrollView>

      {/* ── Edit Deck Modal ── */}
      <Modal visible={editDeckModal} animationType="slide" transparent onRequestClose={() => setEditDeckModal(false)}>
        <View style={styles.overlay}>
          <View style={styles.sheet}>
            <View style={styles.sheetHandle} />
            <View style={styles.sheetHeader}>
              <Text style={styles.sheetTitle}>Editar mazo</Text>
              <TouchableOpacity onPress={() => setEditDeckModal(false)} hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}>
                <X size={22} color={L.textSub} strokeWidth={2} />
              </TouchableOpacity>
            </View>
            <Text style={styles.inputLabel}>Ícono</Text>
            <ScrollView horizontal showsHorizontalScrollIndicator={false} style={{ marginBottom: Spacing.sm }} contentContainerStyle={{ gap: 10, paddingVertical: 4 }}>
              {EMOJIS.map(e => (
                <TouchableOpacity key={e} onPress={() => setDeckIcon(e)} style={[styles.emojiBtn, deckIcon === e && styles.emojiBtnActive]}>
                  <Text style={{ fontSize: 24 }}>{e}</Text>
                </TouchableOpacity>
              ))}
            </ScrollView>
            <Text style={styles.inputLabel}>Nombre</Text>
            <TextInput style={styles.textInput} placeholder="Nombre del mazo" placeholderTextColor={L.textMuted} value={deckName} onChangeText={setDeckName} />
            <Text style={styles.inputLabel}>Descripción (opcional)</Text>
            <TextInput style={styles.textInput} placeholder="Breve descripción" placeholderTextColor={L.textMuted} value={deckDesc} onChangeText={setDeckDesc} />
            <TouchableOpacity onPress={saveEditDeck} disabled={!deckName.trim()} activeOpacity={0.85} style={[styles.primaryBtn, !deckName.trim() && styles.primaryBtnDisabled]}>
              <Text style={styles.primaryBtnText}>GUARDAR CAMBIOS</Text>
            </TouchableOpacity>
          </View>
        </View>
      </Modal>

      {/* ── Three-dots Menu ── */}
      <Modal visible={menuModal} transparent animationType="fade" onRequestClose={() => setMenuModal(false)}>
        <TouchableOpacity style={styles.menuOverlay} activeOpacity={1} onPress={() => setMenuModal(false)}>
          <View style={styles.menuSheet}>
            {[
              { icon: <Pencil size={18} color={L.text} strokeWidth={2} />, label: 'Editar mazo', onPress: openEditDeck },
              { icon: <RotateCcw size={18} color={L.orange} strokeWidth={2} />, label: 'Reiniciar progreso', onPress: resetProgress, color: L.orange },
              { icon: <Trash2 size={18} color={L.red} strokeWidth={2} />, label: 'Eliminar mazo', onPress: deleteDeck, color: L.red },
            ].map((item, i) => (
              <TouchableOpacity key={i} onPress={item.onPress} style={styles.menuItem}>
                {item.icon}
                <Text style={[styles.menuItemText, item.color ? { color: item.color } : {}]}>{item.label}</Text>
              </TouchableOpacity>
            ))}
          </View>
        </TouchableOpacity>
      </Modal>
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: L.bg },
  header: {
    flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between',
    paddingTop: 55, paddingHorizontal: Spacing.lg, paddingBottom: Spacing.md, backgroundColor: L.bg,
  },
  headerBtn: { width: 36, height: 36, justifyContent: 'center', alignItems: 'center' },
  headerTitle: { flex: 1, fontFamily: 'Nunito-ExtraBold', fontSize: FontSize.lg, fontWeight: '800', color: L.text, textAlign: 'center', marginHorizontal: Spacing.sm },
  headerRight: { flexDirection: 'row', alignItems: 'center', gap: 4 },
  scroll: { paddingHorizontal: Spacing.lg },
  heroSection: { alignItems: 'center', paddingVertical: Spacing.lg },
  heroBox: { width: 160, height: 160, borderRadius: 32, justifyContent: 'center', alignItems: 'center', shadowColor: '#000', shadowOffset: { width: 0, height: 8 }, shadowOpacity: 0.12, shadowRadius: 20, elevation: 8 },
  heroEmoji: { fontSize: 80 },
  section: { marginBottom: Spacing.md },
  sectionTitle: { fontFamily: 'Nunito-Bold', fontSize: FontSize.base, fontWeight: '700', color: L.text, marginBottom: Spacing.sm },
  progressRow: { flexDirection: 'row', alignItems: 'center', gap: Spacing.md, marginBottom: 6 },
  progressPct: { fontFamily: 'Nunito-Bold', fontSize: FontSize.base, fontWeight: '700', color: L.text, width: 40, textAlign: 'right' },
  progressLabel: { fontFamily: 'Nunito-Regular', fontSize: FontSize.sm, color: L.textSub },
  statsCard: { flexDirection: 'row', backgroundColor: L.card, borderRadius: 18, paddingVertical: Spacing.lg, marginBottom: Spacing.lg, shadowColor: '#000', shadowOffset: { width: 0, height: 2 }, shadowOpacity: 0.05, shadowRadius: 8, elevation: 2 },
  statCol: { flex: 1, alignItems: 'center', gap: 6 },
  statLabel: { fontFamily: 'Nunito-Regular', fontSize: FontSize.sm, color: L.textSub },
  statValue: { fontFamily: 'Nunito-ExtraBold', fontSize: 28, fontWeight: '800', color: L.text },
  statDivider: { width: 1, backgroundColor: L.divider, marginVertical: 4 },
  studyBtn: { backgroundColor: L.primary, borderRadius: 16, height: 56, justifyContent: 'center', alignItems: 'center', marginBottom: Spacing.xl, shadowColor: L.primary, shadowOffset: { width: 0, height: 4 }, shadowOpacity: 0.3, shadowRadius: 12, elevation: 6 },
  studyBtnDisabled: { opacity: 0.5 },
  studyBtnText: { fontFamily: 'Nunito-ExtraBold', fontSize: FontSize.base, fontWeight: '800', color: '#FFFFFF', letterSpacing: 0.5 },
  actionsTitle: { fontFamily: 'Nunito-Bold', fontSize: FontSize.base, fontWeight: '700', color: L.text, marginBottom: Spacing.sm },
  actionsCard: { backgroundColor: L.card, borderRadius: 18, overflow: 'hidden', shadowColor: '#000', shadowOffset: { width: 0, height: 2 }, shadowOpacity: 0.05, shadowRadius: 8, elevation: 2 },
  actionRow: { flexDirection: 'row', alignItems: 'center', paddingHorizontal: Spacing.lg, paddingVertical: 16, gap: Spacing.md },
  actionIcon: { width: 32, justifyContent: 'center', alignItems: 'center' },
  actionLabel: { flex: 1, fontFamily: 'Nunito-Regular', fontSize: FontSize.base, color: L.text },
  actionDivider: { height: 1, backgroundColor: L.divider, marginLeft: 64 },
  overlay: { flex: 1, justifyContent: 'flex-end', backgroundColor: 'rgba(0,0,0,0.45)' },
  sheet: { backgroundColor: L.card, borderTopLeftRadius: 24, borderTopRightRadius: 24, padding: Spacing.lg, paddingBottom: 40, maxHeight: '90%' },
  sheetHandle: { width: 40, height: 4, borderRadius: 2, backgroundColor: L.divider, alignSelf: 'center', marginBottom: Spacing.lg },
  sheetHeader: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: Spacing.md },
  sheetTitle: { fontFamily: 'Nunito-ExtraBold', fontSize: FontSize.lg, fontWeight: '800', color: L.text },
  inputLabel: { fontFamily: 'Nunito-Bold', fontSize: FontSize.sm, fontWeight: '700', color: L.textSub, marginBottom: 6, marginTop: Spacing.md },
  textInput: { borderWidth: 1.5, borderColor: L.divider, borderRadius: 12, paddingHorizontal: Spacing.md, paddingVertical: 12, fontFamily: 'Nunito-Regular', fontSize: FontSize.base, color: L.text, backgroundColor: L.bg, minHeight: 50 },
  primaryBtn: { backgroundColor: L.primary, borderRadius: 14, height: 52, alignItems: 'center', justifyContent: 'center', marginTop: Spacing.lg },
  primaryBtnDisabled: { opacity: 0.45 },
  primaryBtnText: { color: '#FFFFFF', fontFamily: 'Nunito-Bold', fontSize: FontSize.base, fontWeight: '700', letterSpacing: 0.5 },
  emojiBtn: { width: 44, height: 44, borderRadius: 12, justifyContent: 'center', alignItems: 'center', backgroundColor: L.bg },
  emojiBtnActive: { backgroundColor: L.primarySoft, borderWidth: 2, borderColor: L.primary },
  menuOverlay: { flex: 1, justifyContent: 'center', alignItems: 'center', backgroundColor: 'rgba(0,0,0,0.4)' },
  menuSheet: { backgroundColor: L.card, borderRadius: 20, width: '78%', overflow: 'hidden' },
  menuItem: { flexDirection: 'row', alignItems: 'center', gap: Spacing.md, paddingVertical: 14, paddingHorizontal: Spacing.lg },
  menuItemText: { fontFamily: 'Nunito-Regular', fontSize: FontSize.base, color: L.text },
});
