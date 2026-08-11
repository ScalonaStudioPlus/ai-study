import { useState, useEffect, useCallback, useMemo } from 'react';
import {
  View, Text, StyleSheet, FlatList, TouchableOpacity,
  RefreshControl, Modal, TextInput, Alert, ScrollView,
  Dimensions,
} from 'react-native';
import Svg, { Circle } from 'react-native-svg';
import { useAuth } from '@/contexts/AuthContext';
import { Spacing, Radius, FontSize } from '@/constants/theme';
import { Search, Plus, MoreVertical, Trash2, Pencil, Copy, X } from 'lucide-react-native';
import { supabase } from '@/lib/supabase';
import { router } from 'expo-router';

// ── Light palette for this screen ──
const L = {
  bg: '#F2F2F7',
  card: '#FFFFFF',
  text: '#1C1C1E',
  textSub: '#8E8E93',
  textMuted: '#AEAEB2',
  primary: '#5B3FDE',
  primaryLight: '#EDE9FF',
  searchBg: '#E5E5EA',
  divider: '#F2F2F7',
  green: '#22C55E',
  orange: '#F59E0B',
  red: '#EF4444',
  ringTrack: '#E5E7EB',
};

const EMOJIS = [
  '🧠','📚','🔬','⚗️','🧬','🫀','🫁','🏥','✈️','🌍',
  '🗣️','💻','📊','📐','🔢','🎨','🎵','🏋️','⚽','🍎',
  '🐍','☕','🦋','🌿','🔭','⚡','🏛️','📜','🎯','🌎',
];

const { width } = Dimensions.get('window');
const CARD_GAP = 12;
const CARD_W = (width - Spacing.lg * 2 - CARD_GAP) / 2;

interface Deck {
  id: string;
  name: string;
  description: string | null;
  color: string;
  icon: string;
  card_count: number;
  favorites: boolean;
  created_at: string;
  updated_at: string;
}

// ── Progress ring via SVG ──
function ProgressRing({ percent }: { percent: number }) {
  const size = 52;
  const stroke = 5;
  const radius = (size - stroke) / 2;
  const circumference = 2 * Math.PI * radius;
  const offset = circumference - (Math.min(percent, 100) / 100) * circumference;
  const color = percent >= 60 ? L.green : percent >= 30 ? L.orange : L.red;

  return (
    <View style={ringStyles.wrap}>
      <Svg width={size} height={size} style={{ transform: [{ rotate: '-90deg' }] }}>
        <Circle
          cx={size / 2} cy={size / 2} r={radius}
          stroke={L.ringTrack} strokeWidth={stroke} fill="none"
        />
        <Circle
          cx={size / 2} cy={size / 2} r={radius}
          stroke={color} strokeWidth={stroke} fill="none"
          strokeDasharray={`${circumference} ${circumference}`}
          strokeDashoffset={offset}
          strokeLinecap="round"
        />
      </Svg>
      <View style={ringStyles.label}>
        <Text style={[ringStyles.pct, { color }]}>{Math.round(percent)}%</Text>
      </View>
    </View>
  );
}

const ringStyles = StyleSheet.create({
  wrap: { width: 52, height: 52, justifyContent: 'center', alignItems: 'center' },
  label: { position: 'absolute', justifyContent: 'center', alignItems: 'center' },
  pct: { fontFamily: 'Nunito-Bold', fontSize: 11, fontWeight: '700' },
});

type FilterType = 'all' | 'recent' | 'favorites';

export default function LibraryScreen() {
  const { user } = useAuth();
  const [decks, setDecks] = useState<Deck[]>([]);
  const [progress, setProgress] = useState<Record<string, number>>({});
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [search, setSearch] = useState('');
  const [filter, setFilter] = useState<FilterType>('all');
  const [modalVisible, setModalVisible] = useState(false);
  const [editingDeck, setEditingDeck] = useState<Deck | null>(null);
  const [deckName, setDeckName] = useState('');
  const [deckDesc, setDeckDesc] = useState('');
  const [deckIcon, setDeckIcon] = useState(EMOJIS[0]);
  const [menuDeck, setMenuDeck] = useState<Deck | null>(null);

  const loadDecks = useCallback(async () => {
    if (!user) return;
    try {
      const { data, error } = await supabase
        .from('decks')
        .select('id, name, description, color, icon, card_count, favorites, created_at, updated_at')
        .eq('user_id', user.id)
        .order('updated_at', { ascending: false });

      if (error || !data) return;
      setDecks(data);

      // Batch-fetch progress (reviewed cards) for all decks
      if (data.length > 0) {
        const ids = data.map(d => d.id);
        const { data: cards } = await supabase
          .from('cards')
          .select('deck_id, last_review')
          .in('deck_id', ids);

        if (cards) {
          const countMap: Record<string, { total: number; reviewed: number }> = {};
          cards.forEach(c => {
            if (!countMap[c.deck_id]) countMap[c.deck_id] = { total: 0, reviewed: 0 };
            countMap[c.deck_id].total++;
            if (c.last_review) countMap[c.deck_id].reviewed++;
          });
          const pct: Record<string, number> = {};
          data.forEach(d => {
            const entry = countMap[d.id];
            pct[d.id] = entry && entry.total > 0 ? (entry.reviewed / entry.total) * 100 : 0;
          });
          setProgress(pct);
        }
      }
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, [user]);

  useEffect(() => { loadDecks(); }, [loadDecks]);

  const isNew = (deck: Deck) => {
    const created = new Date(deck.created_at).getTime();
    const oneDayAgo = Date.now() - 24 * 60 * 60 * 1000;
    return created > oneDayAgo;
  };

  const filtered = useMemo(() => {
    let list = decks;
    if (filter === 'favorites') list = list.filter(d => d.favorites);
    if (filter === 'recent') list = list.slice(0, 6);
    if (search.trim()) {
      const q = search.trim().toLowerCase();
      list = list.filter(d => d.name.toLowerCase().includes(q));
    }
    return list;
  }, [decks, filter, search]);

  const openCreateModal = () => {
    setEditingDeck(null); setDeckName(''); setDeckDesc(''); setDeckIcon(EMOJIS[0]);
    setModalVisible(true);
  };

  const openEditModal = (deck: Deck) => {
    setEditingDeck(deck); setDeckName(deck.name);
    setDeckDesc(deck.description || ''); setDeckIcon(deck.icon || EMOJIS[0]);
    setMenuDeck(null); setModalVisible(true);
  };

  const saveDeck = async () => {
    if (!user || !deckName.trim()) return;
    try {
      if (editingDeck) {
        await supabase.from('decks').update({ name: deckName.trim(), description: deckDesc.trim(), icon: deckIcon }).eq('id', editingDeck.id);
      } else {
        await supabase.from('decks').insert({ user_id: user.id, name: deckName.trim(), description: deckDesc.trim(), icon: deckIcon, card_count: 0 });
      }
      setModalVisible(false); loadDecks();
    } catch (_) { Alert.alert('Error', 'No se pudo guardar el mazo'); }
  };

  const toggleFavorite = async (deck: Deck) => {
    await supabase.from('decks').update({ favorites: !deck.favorites }).eq('id', deck.id);
    setMenuDeck(null); loadDecks();
  };

  const deleteDeck = (deck: Deck) => {
    Alert.alert('Eliminar mazo', `¿Eliminar "${deck.name}" y todas sus tarjetas?`, [
      { text: 'Cancelar', style: 'cancel' },
      { text: 'Eliminar', style: 'destructive', onPress: async () => {
        await supabase.from('decks').delete().eq('id', deck.id);
        setMenuDeck(null); loadDecks();
      }},
    ]);
  };

  const duplicateDeck = async (deck: Deck) => {
    if (!user) return;
    const { data: nd } = await supabase.from('decks').insert({ user_id: user.id, name: `${deck.name} (copia)`, icon: deck.icon, description: deck.description, card_count: 0 }).select().single();
    if (nd) {
      const { data: cards } = await supabase.from('cards').select('*').eq('deck_id', deck.id);
      if (cards?.length) {
        await supabase.from('cards').insert(cards.map(c => ({ deck_id: nd.id, front: c.front, back: c.back, type: c.type })));
        await supabase.from('decks').update({ card_count: cards.length }).eq('id', nd.id);
      }
    }
    setMenuDeck(null); loadDecks();
  };

  const renderDeck = ({ item, index }: { item: Deck; index: number }) => (
    <TouchableOpacity
      onPress={() => router.push(`/deck/${item.id}`)}
      activeOpacity={0.85}
      style={[styles.card, index % 2 === 0 ? { marginRight: CARD_GAP / 2 } : { marginLeft: CARD_GAP / 2 }]}
    >
      {/* Menu button */}
      <TouchableOpacity onPress={() => setMenuDeck(item)} style={styles.cardMenu} hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}>
        <MoreVertical size={16} color={L.textMuted} strokeWidth={2} />
      </TouchableOpacity>

      {/* New badge */}
      {isNew(item) && (
        <View style={styles.newBadge}>
          <Text style={styles.newBadgeText}>NUEVO</Text>
        </View>
      )}

      {/* Emoji icon */}
      <Text style={styles.cardEmoji}>{item.icon || '🧠'}</Text>

      {/* Info */}
      <Text style={styles.cardName} numberOfLines={2}>{item.name}</Text>
      <Text style={styles.cardCount}>{item.card_count} tarjetas</Text>

      {/* Progress ring */}
      <View style={styles.cardFooter}>
        <ProgressRing percent={progress[item.id] ?? 0} />
      </View>
    </TouchableOpacity>
  );

  return (
    <View style={styles.root}>
      {/* ── Header ── */}
      <View style={styles.header}>
        <Text style={styles.title}>Biblioteca</Text>
        <TouchableOpacity onPress={openCreateModal} activeOpacity={0.85} style={styles.fab}>
          <Plus size={22} color="#FFFFFF" strokeWidth={2.5} />
        </TouchableOpacity>
      </View>

      {/* ── Search bar ── */}
      <View style={styles.searchRow}>
        <View style={styles.searchBar}>
          <Search size={16} color={L.textMuted} strokeWidth={2} />
          <TextInput
            style={styles.searchInput}
            placeholder="Buscar mazos"
            placeholderTextColor={L.textMuted}
            value={search}
            onChangeText={setSearch}
          />
        </View>
        <TouchableOpacity style={styles.dotsBtn} hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}>
          <MoreVertical size={20} color={L.text} strokeWidth={2} />
        </TouchableOpacity>
      </View>

      {/* ── Filter tabs ── */}
      <View style={styles.filterRow}>
        {([['all', 'Todos'], ['recent', 'Recientes'], ['favorites', 'Favoritos']] as [FilterType, string][]).map(([key, label]) => (
          <TouchableOpacity
            key={key}
            onPress={() => setFilter(key)}
            activeOpacity={0.8}
            style={[styles.filterChip, filter === key && styles.filterChipActive]}
          >
            <Text style={[styles.filterChipText, filter === key && styles.filterChipTextActive]}>{label}</Text>
          </TouchableOpacity>
        ))}
      </View>

      {/* ── Grid ── */}
      {filtered.length === 0 && !loading ? (
        <View style={styles.emptyState}>
          <Text style={styles.emptyEmoji}>📚</Text>
          <Text style={styles.emptyTitle}>
            {search ? 'Sin resultados' : 'Tu biblioteca está vacía'}
          </Text>
          <Text style={styles.emptySubtitle}>
            {search ? 'Prueba con otro término' : 'Crea tu primer mazo para empezar a estudiar'}
          </Text>
          {!search && (
            <TouchableOpacity onPress={openCreateModal} activeOpacity={0.85} style={styles.emptyBtn}>
              <Plus size={18} color="#FFFFFF" strokeWidth={2.5} />
              <Text style={styles.emptyBtnText}>CREAR MAZO</Text>
            </TouchableOpacity>
          )}
        </View>
      ) : (
        <FlatList
          data={filtered}
          keyExtractor={d => d.id}
          renderItem={renderDeck}
          numColumns={2}
          contentContainerStyle={styles.grid}
          showsVerticalScrollIndicator={false}
          refreshControl={<RefreshControl refreshing={refreshing} onRefresh={() => { setRefreshing(true); loadDecks(); }} tintColor={L.primary} />}
        />
      )}

      {/* ── Create / Edit Modal ── */}
      <Modal visible={modalVisible} animationType="slide" transparent onRequestClose={() => setModalVisible(false)}>
        <View style={styles.modalOverlay}>
          <View style={styles.modalSheet}>
            <View style={styles.modalHandle} />
            <View style={styles.modalHeader}>
              <Text style={styles.modalTitle}>{editingDeck ? 'Editar mazo' : 'Nuevo mazo'}</Text>
              <TouchableOpacity onPress={() => setModalVisible(false)} hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}>
                <X size={22} color={L.textSub} strokeWidth={2} />
              </TouchableOpacity>
            </View>

            {/* Emoji picker */}
            <Text style={styles.inputLabel}>Ícono</Text>
            <ScrollView horizontal showsHorizontalScrollIndicator={false} style={styles.emojiScroll} contentContainerStyle={styles.emojiList}>
              {EMOJIS.map(e => (
                <TouchableOpacity
                  key={e}
                  onPress={() => setDeckIcon(e)}
                  style={[styles.emojiBtn, deckIcon === e && styles.emojiBtnActive]}
                >
                  <Text style={styles.emojiOption}>{e}</Text>
                </TouchableOpacity>
              ))}
            </ScrollView>

            <Text style={styles.inputLabel}>Nombre</Text>
            <TextInput
              style={styles.textInput}
              placeholder="Ej. Anatomía Humana"
              placeholderTextColor={L.textMuted}
              value={deckName}
              onChangeText={setDeckName}
              autoFocus
            />

            <Text style={styles.inputLabel}>Descripción (opcional)</Text>
            <TextInput
              style={styles.textInput}
              placeholder="Breve descripción del mazo"
              placeholderTextColor={L.textMuted}
              value={deckDesc}
              onChangeText={setDeckDesc}
            />

            <TouchableOpacity
              onPress={saveDeck}
              disabled={!deckName.trim()}
              activeOpacity={0.85}
              style={[styles.saveBtn, !deckName.trim() && styles.saveBtnDisabled]}
            >
              <Text style={styles.saveBtnText}>{editingDeck ? 'GUARDAR CAMBIOS' : 'CREAR MAZO'}</Text>
            </TouchableOpacity>
          </View>
        </View>
      </Modal>

      {/* ── Context Menu ── */}
      <Modal visible={!!menuDeck} transparent animationType="fade" onRequestClose={() => setMenuDeck(null)}>
        <TouchableOpacity style={styles.menuOverlay} activeOpacity={1} onPress={() => setMenuDeck(null)}>
          <View style={styles.menuSheet}>
            <View style={styles.menuTitleRow}>
              <Text style={styles.menuTitleEmoji}>{menuDeck?.icon || '🧠'}</Text>
              <Text style={styles.menuTitleText} numberOfLines={1}>{menuDeck?.name}</Text>
            </View>
            <View style={styles.menuDivider} />
            {[
              { label: 'Editar', icon: <Pencil size={18} color={L.text} strokeWidth={2} />, onPress: () => menuDeck && openEditModal(menuDeck) },
              { label: menuDeck?.favorites ? 'Quitar favorito' : 'Añadir favorito', icon: <Text style={{ fontSize: 18 }}>{menuDeck?.favorites ? '💛' : '🤍'}</Text>, onPress: () => menuDeck && toggleFavorite(menuDeck) },
              { label: 'Duplicar', icon: <Copy size={18} color={L.text} strokeWidth={2} />, onPress: () => menuDeck && duplicateDeck(menuDeck) },
              { label: 'Eliminar', icon: <Trash2 size={18} color={L.red} strokeWidth={2} />, onPress: () => menuDeck && deleteDeck(menuDeck), danger: true },
            ].map((item, i) => (
              <TouchableOpacity key={i} onPress={item.onPress} style={styles.menuItem}>
                {item.icon}
                <Text style={[styles.menuItemText, item.danger && { color: L.red }]}>{item.label}</Text>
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

  // Header
  header: {
    flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center',
    paddingHorizontal: Spacing.lg, paddingTop: 56, paddingBottom: Spacing.sm,
    backgroundColor: L.bg,
  },
  title: { fontFamily: 'Nunito-ExtraBold', fontSize: 28, fontWeight: '800', color: L.text },
  fab: {
    width: 44, height: 44, borderRadius: 22,
    backgroundColor: L.primary, justifyContent: 'center', alignItems: 'center',
  },

  // Search
  searchRow: {
    flexDirection: 'row', alignItems: 'center',
    paddingHorizontal: Spacing.lg, marginBottom: Spacing.md, gap: Spacing.sm,
  },
  searchBar: {
    flex: 1, flexDirection: 'row', alignItems: 'center',
    backgroundColor: L.searchBg, borderRadius: 12,
    paddingHorizontal: Spacing.md, height: 44, gap: Spacing.sm,
  },
  searchInput: {
    flex: 1, fontFamily: 'Nunito-Regular', fontSize: FontSize.base,
    color: L.text, height: '100%',
  },
  dotsBtn: {
    width: 44, height: 44, borderRadius: 12,
    backgroundColor: L.searchBg, justifyContent: 'center', alignItems: 'center',
  },

  // Filter chips
  filterRow: {
    flexDirection: 'row', gap: Spacing.sm,
    paddingHorizontal: Spacing.lg, marginBottom: Spacing.md,
  },
  filterChip: {
    paddingHorizontal: Spacing.md, paddingVertical: 8,
    borderRadius: 20,
  },
  filterChipActive: { backgroundColor: L.primary },
  filterChipText: { fontFamily: 'Nunito-Bold', fontSize: FontSize.base, fontWeight: '700', color: L.textSub },
  filterChipTextActive: { color: '#FFFFFF' },

  // Grid
  grid: { paddingHorizontal: Spacing.lg, paddingBottom: 100 },

  // Card
  card: {
    width: CARD_W, backgroundColor: L.card,
    borderRadius: 18, padding: 16, marginBottom: CARD_GAP,
    shadowColor: '#000', shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.07, shadowRadius: 8, elevation: 3,
  },
  cardMenu: { position: 'absolute', top: 12, right: 12 },
  newBadge: { position: 'absolute', top: 12, left: 12, backgroundColor: '#22C55E', borderRadius: 6, paddingHorizontal: 6, paddingVertical: 2 },
  newBadgeText: { fontFamily: 'Nunito-Bold', fontSize: 9, fontWeight: '700', color: '#FFFFFF', letterSpacing: 0.5 },
  cardEmoji: { fontSize: 40, marginBottom: 8, marginTop: 4 },
  cardName: { fontFamily: 'Nunito-Bold', fontSize: FontSize.base, fontWeight: '700', color: L.text, marginBottom: 4, lineHeight: 20 },
  cardCount: { fontFamily: 'Nunito-Regular', fontSize: FontSize.sm, color: L.textSub, marginBottom: Spacing.md },
  cardFooter: { alignItems: 'flex-end' },

  // Empty
  emptyState: { flex: 1, justifyContent: 'center', alignItems: 'center', padding: Spacing.xl, gap: Spacing.sm },
  emptyEmoji: { fontSize: 56 },
  emptyTitle: { fontFamily: 'Nunito-ExtraBold', fontSize: FontSize.xl, fontWeight: '800', color: L.text, textAlign: 'center' },
  emptySubtitle: { fontFamily: 'Nunito-Regular', fontSize: FontSize.base, color: L.textSub, textAlign: 'center', lineHeight: 22 },
  emptyBtn: {
    flexDirection: 'row', alignItems: 'center', gap: Spacing.sm, marginTop: Spacing.md,
    backgroundColor: L.primary, borderRadius: 14, paddingHorizontal: Spacing.xl, paddingVertical: 14,
  },
  emptyBtnText: { color: '#FFFFFF', fontFamily: 'Nunito-Bold', fontSize: FontSize.base, fontWeight: '700', letterSpacing: 0.5 },

  // Modal sheet
  modalOverlay: { flex: 1, justifyContent: 'flex-end', backgroundColor: 'rgba(0,0,0,0.45)' },
  modalSheet: {
    backgroundColor: '#FFFFFF', borderTopLeftRadius: 24, borderTopRightRadius: 24,
    padding: Spacing.lg, paddingBottom: 40,
  },
  modalHandle: { width: 40, height: 4, borderRadius: 2, backgroundColor: '#E5E7EB', alignSelf: 'center', marginBottom: Spacing.lg },
  modalHeader: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: Spacing.lg },
  modalTitle: { fontFamily: 'Nunito-ExtraBold', fontSize: FontSize.lg, fontWeight: '800', color: L.text },
  inputLabel: { fontFamily: 'Nunito-Bold', fontSize: FontSize.sm, fontWeight: '700', color: L.textSub, marginBottom: Spacing.xs, marginTop: Spacing.md },
  emojiScroll: { marginBottom: Spacing.xs },
  emojiList: { gap: Spacing.sm, paddingVertical: 4 },
  emojiBtn: { width: 44, height: 44, borderRadius: 12, justifyContent: 'center', alignItems: 'center', backgroundColor: L.bg },
  emojiBtnActive: { backgroundColor: L.primaryLight, borderWidth: 2, borderColor: L.primary },
  emojiOption: { fontSize: 24 },
  textInput: {
    borderWidth: 1.5, borderColor: '#E5E7EB', borderRadius: 12,
    paddingHorizontal: Spacing.md, paddingVertical: 12,
    fontFamily: 'Nunito-Regular', fontSize: FontSize.base, color: L.text,
    backgroundColor: L.bg,
  },
  saveBtn: {
    backgroundColor: L.primary, borderRadius: 14, height: 52,
    alignItems: 'center', justifyContent: 'center', marginTop: Spacing.lg,
  },
  saveBtnDisabled: { opacity: 0.45 },
  saveBtnText: { color: '#FFFFFF', fontFamily: 'Nunito-Bold', fontSize: FontSize.base, fontWeight: '700', letterSpacing: 0.5 },

  // Context menu
  menuOverlay: { flex: 1, justifyContent: 'center', alignItems: 'center', backgroundColor: 'rgba(0,0,0,0.4)' },
  menuSheet: { backgroundColor: '#FFFFFF', borderRadius: 20, width: '78%', overflow: 'hidden', paddingBottom: 4 },
  menuTitleRow: { flexDirection: 'row', alignItems: 'center', gap: Spacing.sm, padding: Spacing.md, paddingBottom: Spacing.sm },
  menuTitleEmoji: { fontSize: 22 },
  menuTitleText: { fontFamily: 'Nunito-Bold', fontSize: FontSize.base, fontWeight: '700', color: L.text, flex: 1 },
  menuDivider: { height: 1, backgroundColor: L.bg, marginBottom: 4 },
  menuItem: { flexDirection: 'row', alignItems: 'center', gap: Spacing.md, paddingVertical: 13, paddingHorizontal: Spacing.lg },
  menuItemText: { fontFamily: 'Nunito-Regular', fontSize: FontSize.base, color: L.text },
});
