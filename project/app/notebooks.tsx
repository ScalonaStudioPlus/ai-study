import { useState, useEffect, useCallback } from 'react';
import {
  View, Text, StyleSheet, FlatList, TouchableOpacity,
  RefreshControl, Modal, TextInput, ScrollView, Alert,
  Dimensions,
} from 'react-native';
import { router } from 'expo-router';
import { useAuth } from '@/contexts/AuthContext';
import { supabase } from '@/lib/supabase';
import { Spacing, Radius, FontSize } from '@/constants/theme';
import {
  ChevronLeft, Plus, X, BookOpen, FileText, Link2,
  Video, Type, Image as ImageIcon, Sparkles, Trash2,
} from 'lucide-react-native';

const { width } = Dimensions.get('window');
const CARD_GAP = 12;
const CARD_W = (width - Spacing.lg * 2 - CARD_GAP) / 2;

const D = {
  bg: '#0D0F1F',
  card: '#191B30',
  cardBorder: 'rgba(255,255,255,0.07)',
  text: '#FFFFFF',
  textSoft: 'rgba(255,255,255,0.55)',
  textMuted: 'rgba(255,255,255,0.35)',
  purple: '#6C4FEE',
  purpleLight: '#8B7BF5',
  green: '#58CC02',
  macaw: '#1CB0F6',
  fox: '#FF9600',
  bee: '#FFC800',
};

const EMOJIS = ['📓','🧠','📚','🔬','⚗️','🧬','🫀','🫁','🏥','✈️','🌍','🗣️','💻','📊','📐','🔢','🎨','🎵','🏋️','⚽','🍎','🐍','☕','🦋','🌿','🔭','⚡','🏛️','📜','🎯'];

interface Notebook {
  id: string;
  title: string;
  description: string | null;
  icon: string;
  color: string;
  status: string;
  created_at: string;
  source_count: number;
  artifact_count: number;
}

export default function NotebooksScreen() {
  const { user, loading: authLoading } = useAuth();
  const [notebooks, setNotebooks] = useState<Notebook[]>([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [createModal, setCreateModal] = useState(false);
  const [nbTitle, setNbTitle] = useState('');
  const [nbDesc, setNbDesc] = useState('');
  const [nbIcon, setNbIcon] = useState(EMOJIS[0]);
  const [creating, setCreating] = useState(false);
  const [createError, setCreateError] = useState('');

  const load = useCallback(async () => {
    if (authLoading) return;
    try {
      let uid = user?.id;
      if (!uid) {
        const { data: { session } } = await supabase.auth.getSession();
        uid = session?.user?.id;
      }
      if (!uid) return;

      const { data, error } = await supabase
        .from('notebooks')
        .select('id, title, description, icon, color, status, created_at')
        .eq('user_id', uid)
        .order('updated_at', { ascending: false });

      if (error || !data) return;

      const ids = data.map(n => n.id);
      let sourceCounts: Record<string, number> = {};
      let artifactCounts: Record<string, number> = {};

      if (ids.length > 0) {
        const [sourcesRes, artifactsRes] = await Promise.all([
          supabase.from('notebook_sources').select('notebook_id').in('notebook_id', ids),
          supabase.from('notebook_artifacts').select('notebook_id').in('notebook_id', ids),
        ]);
        if (sourcesRes.data) {
          sourcesRes.data.forEach(s => {
            sourceCounts[s.notebook_id] = (sourceCounts[s.notebook_id] || 0) + 1;
          });
        }
        if (artifactsRes.data) {
          artifactsRes.data.forEach(a => {
            artifactCounts[a.notebook_id] = (artifactCounts[a.notebook_id] || 0) + 1;
          });
        }
      }

      setNotebooks(data.map(n => ({
        ...n,
        source_count: sourceCounts[n.id] || 0,
        artifact_count: artifactCounts[n.id] || 0,
      })));
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, [user, authLoading]);

  useEffect(() => { load(); }, [load]);

  const createNotebook = async () => {
    if (!nbTitle.trim() || creating || authLoading) return;
    setCreating(true);
    setCreateError('');
    try {
      // Read session from local storage — no network call needed
      let uid = user?.id;
      if (!uid) {
        const { data: { session } } = await supabase.auth.getSession();
        uid = session?.user?.id;
      }
      if (!uid) throw new Error('No hay sesión activa. Cierra sesión y vuelve a entrar.');

      // Step 1: insert
      const { error: insertError } = await supabase
        .from('notebooks')
        .insert({
          user_id: uid,
          title: nbTitle.trim(),
          icon: nbIcon,
          ...(nbDesc.trim() ? { description: nbDesc.trim() } : {}),
        });
      if (insertError) throw insertError;

      // Step 2: fetch the new row separately (avoids maybeSingle RLS quirk)
      const { data: rows, error: selectError } = await supabase
        .from('notebooks')
        .select('id')
        .eq('user_id', uid)
        .eq('title', nbTitle.trim())
        .order('created_at', { ascending: false })
        .limit(1);
      if (selectError) throw selectError;
      const newId = rows?.[0]?.id;
      if (!newId) throw new Error('No se pudo obtener el cuaderno creado');

      setCreateModal(false);
      setNbTitle('');
      setNbDesc('');
      setNbIcon(EMOJIS[0]);
      router.push(`/notebook/${newId}`);
    } catch (err: any) {
      console.error('[createNotebook]', err);
      setCreateError(err?.message || 'No se pudo crear el cuaderno');
    } finally {
      setCreating(false);
    }
  };

  const deleteNotebook = (nb: Notebook) => {
    Alert.alert('Eliminar cuaderno', `¿Eliminar "${nb.title}" y todo su contenido?`, [
      { text: 'Cancelar', style: 'cancel' },
      { text: 'Eliminar', style: 'destructive', onPress: async () => {
        await supabase.from('notebooks').delete().eq('id', nb.id);
        load();
      }},
    ]);
  };

  const renderNotebook = ({ item, index }: { item: Notebook; index: number }) => (
    <TouchableOpacity
      onPress={() => router.push(`/notebook/${item.id}`)}
      onLongPress={() => deleteNotebook(item)}
      activeOpacity={0.85}
      style={[styles.card, index % 2 === 0 ? { marginRight: CARD_GAP / 2 } : { marginLeft: CARD_GAP / 2 }]}
    >
      <Text style={styles.cardEmoji}>{item.icon || '📓'}</Text>
      <Text style={styles.cardTitle} numberOfLines={2}>{item.title}</Text>
      {item.description ? (
        <Text style={styles.cardDesc} numberOfLines={1}>{item.description}</Text>
      ) : null}
      <View style={styles.cardFooter}>
        <View style={styles.badge}>
          <FileText size={11} color={D.macaw} strokeWidth={2} />
          <Text style={styles.badgeText}>{item.source_count}</Text>
        </View>
        <View style={styles.badge}>
          <Sparkles size={11} color={D.bee} strokeWidth={2} />
          <Text style={styles.badgeText}>{item.artifact_count}</Text>
        </View>
      </View>
    </TouchableOpacity>
  );

  return (
    <View style={styles.root}>
      <View style={styles.header}>
        <TouchableOpacity onPress={() => router.back()} hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}>
          <ChevronLeft size={24} color={D.text} strokeWidth={2.5} />
        </TouchableOpacity>
        <Text style={styles.headerTitle}>Cuadernos</Text>
        <TouchableOpacity onPress={() => setCreateModal(true)} hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}>
          <Plus size={26} color={D.text} strokeWidth={2.5} />
        </TouchableOpacity>
      </View>

      <View style={styles.introCard}>
        <View style={styles.introIcon}>
          <Sparkles size={22} color={D.purpleLight} strokeWidth={2} />
        </View>
        <View style={styles.introText}>
          <Text style={styles.introTitle}>Studio AI</Text>
          <Text style={styles.introSub}>Importa contenido y genera flashcards, mapas mentales y más</Text>
        </View>
      </View>

      {notebooks.length === 0 && !loading ? (
        <View style={styles.emptyState}>
          <View style={styles.emptyIcon}>
            <BookOpen size={36} color={D.textMuted} strokeWidth={1.5} />
          </View>
          <Text style={styles.emptyTitle}>No tienes cuadernos</Text>
          <Text style={styles.emptySub}>Crea tu primer cuaderno para empezar a estudiar con IA</Text>
          <TouchableOpacity onPress={() => setCreateModal(true)} activeOpacity={0.85} style={styles.emptyBtn}>
            <Plus size={18} color="#FFFFFF" strokeWidth={2.5} />
            <Text style={styles.emptyBtnText}>CREAR CUADERNO</Text>
          </TouchableOpacity>
        </View>
      ) : (
        <FlatList
          data={notebooks}
          keyExtractor={n => n.id}
          renderItem={renderNotebook}
          numColumns={2}
          contentContainerStyle={styles.grid}
          showsVerticalScrollIndicator={false}
          refreshControl={<RefreshControl refreshing={refreshing} onRefresh={() => { setRefreshing(true); load(); }} tintColor={D.purpleLight} />}
        />
      )}

      <Modal visible={createModal} animationType="slide" transparent onRequestClose={() => setCreateModal(false)}>
        <View style={styles.modalOverlay}>
          <View style={styles.modalSheet}>
            <View style={styles.modalHandle} />
            <View style={styles.modalHeader}>
              <Text style={styles.modalTitle}>Nuevo cuaderno</Text>
              <TouchableOpacity onPress={() => setCreateModal(false)} hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}>
                <X size={22} color={D.textSoft} strokeWidth={2} />
              </TouchableOpacity>
            </View>
            <Text style={styles.inputLabel}>Ícono</Text>
            <ScrollView horizontal showsHorizontalScrollIndicator={false} style={styles.emojiScroll} contentContainerStyle={styles.emojiList}>
              {EMOJIS.map(e => (
                <TouchableOpacity key={e} onPress={() => setNbIcon(e)} style={[styles.emojiBtn, nbIcon === e && styles.emojiBtnActive]}>
                  <Text style={styles.emojiOption}>{e}</Text>
                </TouchableOpacity>
              ))}
            </ScrollView>
            <Text style={styles.inputLabel}>Nombre</Text>
            <TextInput
              style={styles.textInput}
              placeholder="Ej. Biología Celular"
              placeholderTextColor={D.textMuted}
              value={nbTitle}
              onChangeText={setNbTitle}
              autoFocus
            />
            <Text style={styles.inputLabel}>Descripción (opcional)</Text>
            <TextInput
              style={styles.textInput}
              placeholder="Breve descripción del cuaderno"
              placeholderTextColor={D.textMuted}
              value={nbDesc}
              onChangeText={setNbDesc}
            />
            {createError ? (
              <View style={styles.errorBox}>
                <Text style={styles.errorText}>{createError}</Text>
              </View>
            ) : null}
            <TouchableOpacity
              onPress={createNotebook}
              disabled={!nbTitle.trim() || creating}
              activeOpacity={0.85}
              style={[styles.saveBtn, (!nbTitle.trim() || creating) && styles.saveBtnDisabled]}
            >
              <Text style={styles.saveBtnText}>{creating ? 'CREANDO...' : 'CREAR CUADERNO'}</Text>
            </TouchableOpacity>
          </View>
        </View>
      </Modal>
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: D.bg },
  header: {
    flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between',
    paddingHorizontal: Spacing.lg, paddingTop: 55, paddingBottom: Spacing.sm,
  },
  headerTitle: { fontFamily: 'Nunito-ExtraBold', fontSize: 22, fontWeight: '800', color: D.text },
  introCard: {
    flexDirection: 'row', alignItems: 'center', gap: Spacing.md,
    backgroundColor: D.card, borderRadius: Radius.xl,
    borderWidth: 1.5, borderColor: D.cardBorder,
    marginHorizontal: Spacing.lg, marginBottom: Spacing.lg, padding: Spacing.md,
  },
  introIcon: {
    width: 44, height: 44, borderRadius: 14,
    backgroundColor: 'rgba(108,79,238,0.18)', justifyContent: 'center', alignItems: 'center',
  },
  introText: { flex: 1 },
  introTitle: { fontFamily: 'Nunito-ExtraBold', fontSize: FontSize.md, fontWeight: '800', color: D.text, marginBottom: 2 },
  introSub: { fontFamily: 'Nunito-Regular', fontSize: FontSize.sm, color: D.textSoft, lineHeight: 18 },
  grid: { paddingHorizontal: Spacing.lg, paddingBottom: 100 },
  card: {
    width: CARD_W, backgroundColor: D.card, borderRadius: Radius.xl,
    borderWidth: 1.5, borderColor: D.cardBorder, padding: Spacing.md, marginBottom: CARD_GAP,
  },
  cardEmoji: { fontSize: 36, marginBottom: Spacing.sm },
  cardTitle: { fontFamily: 'Nunito-Bold', fontSize: FontSize.base, fontWeight: '700', color: D.text, marginBottom: 4, lineHeight: 20 },
  cardDesc: { fontFamily: 'Nunito-Regular', fontSize: FontSize.sm, color: D.textSoft, marginBottom: Spacing.sm },
  cardFooter: { flexDirection: 'row', gap: Spacing.sm, marginTop: Spacing.xs },
  badge: {
    flexDirection: 'row', alignItems: 'center', gap: 4,
    backgroundColor: 'rgba(255,255,255,0.06)', borderRadius: 8,
    paddingHorizontal: 8, paddingVertical: 4,
  },
  badgeText: { fontFamily: 'Nunito-Bold', fontSize: FontSize.xs, fontWeight: '700', color: D.textSoft },
  emptyState: { flex: 1, justifyContent: 'center', alignItems: 'center', padding: Spacing.xl, gap: Spacing.sm },
  emptyIcon: {
    width: 80, height: 80, borderRadius: 40, backgroundColor: D.card,
    justifyContent: 'center', alignItems: 'center', marginBottom: Spacing.sm,
  },
  emptyTitle: { fontFamily: 'Nunito-ExtraBold', fontSize: FontSize.xl, fontWeight: '800', color: D.text },
  emptySub: { fontFamily: 'Nunito-Regular', fontSize: FontSize.base, color: D.textSoft, textAlign: 'center', lineHeight: 22 },
  emptyBtn: {
    flexDirection: 'row', alignItems: 'center', gap: Spacing.sm, marginTop: Spacing.md,
    backgroundColor: D.purple, borderRadius: 14, paddingHorizontal: Spacing.xl, paddingVertical: 14,
  },
  emptyBtnText: { color: '#FFFFFF', fontFamily: 'Nunito-Bold', fontSize: FontSize.base, fontWeight: '700', letterSpacing: 0.5 },
  modalOverlay: { flex: 1, justifyContent: 'flex-end', backgroundColor: 'rgba(0,0,0,0.6)' },
  modalSheet: {
    backgroundColor: D.card, borderTopLeftRadius: 24, borderTopRightRadius: 24,
    padding: Spacing.lg, paddingBottom: 40,
  },
  modalHandle: { width: 40, height: 4, borderRadius: 2, backgroundColor: 'rgba(255,255,255,0.15)', alignSelf: 'center', marginBottom: Spacing.lg },
  modalHeader: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: Spacing.md },
  modalTitle: { fontFamily: 'Nunito-ExtraBold', fontSize: FontSize.lg, fontWeight: '800', color: D.text },
  inputLabel: { fontFamily: 'Nunito-Bold', fontSize: FontSize.sm, fontWeight: '700', color: D.textSoft, marginBottom: 6, marginTop: Spacing.md },
  emojiScroll: { marginBottom: Spacing.xs },
  emojiList: { gap: Spacing.sm, paddingVertical: 4 },
  emojiBtn: { width: 44, height: 44, borderRadius: 12, justifyContent: 'center', alignItems: 'center', backgroundColor: 'rgba(255,255,255,0.05)' },
  emojiBtnActive: { backgroundColor: 'rgba(108,79,238,0.25)', borderWidth: 2, borderColor: D.purple },
  emojiOption: { fontSize: 24 },
  textInput: {
    borderWidth: 1.5, borderColor: 'rgba(255,255,255,0.1)', borderRadius: 12,
    paddingHorizontal: Spacing.md, paddingVertical: 12,
    fontFamily: 'Nunito-Regular', fontSize: FontSize.base, color: D.text,
    backgroundColor: 'rgba(255,255,255,0.04)',
  },
  saveBtn: {
    backgroundColor: D.purple, borderRadius: 14, height: 52,
    alignItems: 'center', justifyContent: 'center', marginTop: Spacing.lg,
  },
  saveBtnDisabled: { opacity: 0.45 },
  saveBtnText: { color: '#FFFFFF', fontFamily: 'Nunito-Bold', fontSize: FontSize.base, fontWeight: '700', letterSpacing: 0.5 },
  errorBox: { backgroundColor: 'rgba(255,75,75,0.12)', borderRadius: 12, padding: Spacing.md, marginTop: Spacing.md },
  errorText: { fontFamily: 'Nunito-Regular', fontSize: FontSize.sm, color: '#FF4B4B', lineHeight: 20 },
});
