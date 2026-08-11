import { useState, useEffect, useRef, useCallback } from 'react';
import { Platform } from 'react-native';
import {
  View, Text, StyleSheet, TouchableOpacity, ScrollView,
  Animated, Dimensions, Modal, TextInput, Alert,
} from 'react-native';
import * as DocumentPicker from 'expo-document-picker';
import { router, useLocalSearchParams } from 'expo-router';
import { ChevronLeft, Settings, FileText, Check, Sparkles, X, Trash2, BookOpen } from 'lucide-react-native';
import { supabase } from '@/lib/supabase';
import { useAuth } from '@/contexts/AuthContext';
import { Spacing, FontSize, Radius } from '@/constants/theme';

async function extractFileText(file: PickedFile): Promise<string> {
  const res = await fetch(file.uri);
  const blob = await res.blob();

  if (file.type === 'text/plain' || file.name.endsWith('.txt')) {
    return await blob.text();
  }

  if (file.name.endsWith('.docx') || file.type.includes('wordprocessingml')) {
    const arrayBuffer = await blob.arrayBuffer();
    // @ts-ignore - mammoth browser build has no types
    const mammoth = await import('mammoth');
    const result = await mammoth.extractRawText({ arrayBuffer });
    return result.value;
  }

  if (file.name.endsWith('.pdf') || file.type.includes('pdf')) {
    const arrayBuffer = await blob.arrayBuffer();
    const pdfjs: any = await import('pdfjs-dist');
    const loadingTask = pdfjs.getDocument({ data: arrayBuffer });
    const pdf = await loadingTask.promise;
    let text = '';
    const maxPages = Math.min(pdf.numPages, 20);
    for (let i = 1; i <= maxPages; i++) {
      const page = await pdf.getPage(i);
      const content = await page.getTextContent();
      text += content.items.map((item: any) => item.str).join(' ') + '\n';
    }
    return text;
  }

  return '';
}

const { width } = Dimensions.get('window');

const L = {
  bg: '#F5F5FA',
  card: '#FFFFFF',
  text: '#1C1C1E',
  textSub: '#8E8E93',
  textMuted: '#C7C7CC',
  border: '#E5E7EB',
  divider: '#F0F0F5',
  primary: '#5B3FDE',
  primaryLight: '#EDE9FF',
  success: '#22C55E',
  successLight: '#DCFCE7',
  stepBg: '#5B3FDE',
  stepText: '#FFFFFF',
  track: '#E5E7EB',
  pdfRed: '#EF4444',
  pdfRedLight: '#FEE2E2',
  previewBg: '#F9F9FC',
  previewBorder: '#E5E7EB',
  btnDisabled: '#D1D5DB',
};

const EMOJIS = ['🧠','📚','🔬','⚗️','🧬','🫀','🫁','🏥','✈️','🌍','🗣️','💻','📊','📐','🔢','🎨','🎵','🏋️','⚽','🍎','🐍','☕','🦋','🌿','🔭','⚡','🏛️','📜','🎯','🌎'];

type Phase = 'idle' | 'analyzing' | 'generating' | 'review';

interface GeneratedCard { front: string; back: string; type: string; }
interface PickedFile { name: string; size: number; uri: string; type: string; }

function formatBytes(bytes: number) {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

function StepBadge({ n, active }: { n: number; active: boolean }) {
  return (
    <View style={[badge.wrap, active ? badge.active : badge.inactive]}>
      <Text style={[badge.text, active ? badge.textActive : badge.textInactive]}>{n}</Text>
    </View>
  );
}

const badge = StyleSheet.create({
  wrap: { width: 28, height: 28, borderRadius: 14, justifyContent: 'center', alignItems: 'center' },
  active: { backgroundColor: L.stepBg },
  inactive: { backgroundColor: L.border },
  text: { fontFamily: 'Nunito-Bold', fontSize: FontSize.sm, fontWeight: '700' },
  textActive: { color: L.stepText },
  textInactive: { color: L.textMuted },
});

function ProgressBar({ progress, animated }: { progress: number; animated: boolean }) {
  const anim = useRef(new Animated.Value(0)).current;

  useEffect(() => {
    if (animated) {
      Animated.timing(anim, {
        toValue: progress / 100,
        duration: 600,
        useNativeDriver: false,
      }).start();
    } else {
      anim.setValue(progress / 100);
    }
  }, [progress, animated]);

  const barWidth = anim.interpolate({
    inputRange: [0, 1],
    outputRange: ['0%', '100%'],
  });

  return (
    <View style={pbStyles.track}>
      <Animated.View style={[pbStyles.fill, { width: barWidth }]} />
      <Text style={pbStyles.pct}>{Math.round(progress)}%</Text>
    </View>
  );
}

const pbStyles = StyleSheet.create({
  track: { height: 12, backgroundColor: L.track, borderRadius: 6, overflow: 'visible', justifyContent: 'center' },
  fill: { position: 'absolute', left: 0, top: 0, bottom: 0, backgroundColor: L.primary, borderRadius: 6 },
  pct: { position: 'absolute', right: 0, fontFamily: 'Nunito-Bold', fontSize: FontSize.xs, fontWeight: '700', color: L.textSub, bottom: -18 },
});

export default function ImportScreen() {
  const { deckId } = useLocalSearchParams<{ deckId?: string }>();
  const { user } = useAuth();

  const [file, setFile] = useState<PickedFile | null>(null);
  const [phase, setPhase] = useState<Phase>('idle');
  const [progress1, setProgress1] = useState(0);
  const [progress2, setProgress2] = useState(0);
  const [cards, setCards] = useState<GeneratedCard[]>([]);
  const [savedDeckId, setSavedDeckId] = useState<string>(deckId || '');
  const [error, setError] = useState('');

  // Confirm modal
  const [confirmModal, setConfirmModal] = useState(false);
  const [deckName, setDeckName] = useState('');
  const [deckIcon, setDeckIcon] = useState('🧠');
  const [saving, setSaving] = useState(false);

  const progress1Ref = useRef(0);
  const progress2Ref = useRef(0);

  const pickFile = async () => {
    if (phase !== 'idle') return;
    const result = await DocumentPicker.getDocumentAsync({
      type: ['application/pdf', 'text/plain', 'application/msword',
        'application/vnd.openxmlformats-officedocument.wordprocessingml.document'],
      copyToCacheDirectory: true,
    });
    if (result.canceled || !result.assets?.length) return;
    const asset = result.assets[0];
    setFile({ name: asset.name, size: asset.size || 0, uri: asset.uri, type: asset.mimeType || 'application/pdf' });
    setError('');
  };

  const animateProgress = (
    setter: (v: number) => void,
    ref: React.MutableRefObject<number>,
    target: number,
    durationMs: number,
    onDone?: () => void,
  ) => {
    const steps = 40;
    const interval = durationMs / steps;
    const increment = (target - ref.current) / steps;
    let count = 0;
    const timer = setInterval(() => {
      count++;
      const next = Math.min(ref.current + increment, target);
      ref.current = next;
      setter(next);
      if (count >= steps || next >= target) {
        clearInterval(timer);
        if (onDone) onDone();
      }
    }, interval);
    return timer;
  };

  const runImport = useCallback(async () => {
    if (!file || !user) return;
    setPhase('analyzing');
    setProgress1(0); setProgress2(0); setCards([]); setError('');
    progress1Ref.current = 0; progress2Ref.current = 0;

    await new Promise<void>(resolve => animateProgress(setProgress1, progress1Ref, 100, 3200, resolve));

    setPhase('generating');

    animateProgress(setProgress2, progress2Ref, 85, 4000);

    try {
      const { data: { session } } = await supabase.auth.getSession();
      const token = session?.access_token || '';

      let fileContent = '';
      try {
        fileContent = await extractFileText(file);
      } catch (e) {
        console.warn('Text extraction failed:', e);
      }

      if (!fileContent || fileContent.trim().length < 20) {
        throw new Error('No se pudo extraer texto del archivo. Asegúrate de que contenga texto seleccionable.');
      }

      const SUPABASE_URL = process.env.EXPO_PUBLIC_SUPABASE_URL;
      const resp = await fetch(`${SUPABASE_URL}/functions/v1/generate-cards`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({
          fileName: file.name,
          fileContent: fileContent.slice(0, 9000),
          deckId: savedDeckId,
        }),
      });

      const data = await resp.json();
      if (!resp.ok) throw new Error(data.error || `HTTP ${resp.status}`);
      const generated: GeneratedCard[] = (data.cards || []).map((c: any) => ({
        front: c.front || c.question || '',
        back: c.back || c.answer || '',
        type: c.type || 'basic',
      }));

      progress2Ref.current = 100;
      setProgress2(100);
      setCards(generated);
      setPhase('review');
    } catch (err: any) {
      const msg = err?.message && !err.message.startsWith('HTTP')
        ? err.message
        : 'No se pudo conectar con el servidor de IA. Verifica tu conexión e inténtalo de nuevo.';
      setError(msg);
      setPhase('idle');
      setProgress1(0); setProgress2(0);
      progress1Ref.current = 0; progress2Ref.current = 0;
    }
  }, [file, user, savedDeckId]);

  // ── Review: delete a card before saving ──
  const deleteCard = (index: number) => {
    setCards(cards.filter((_, i) => i !== index));
  };

  // ── Open confirm modal ──
  const openConfirm = async () => {
    if (cards.length === 0) return;
    if (savedDeckId) {
      const { data } = await supabase.from('decks').select('name, icon').eq('id', savedDeckId).maybeSingle();
      if (data) {
        setDeckName(data.name || 'Nuevo mazo');
        setDeckIcon(data.icon || '🧠');
      } else {
        setDeckName(file?.name?.replace(/\.[^.]+$/, '') || 'Nuevo mazo');
        setDeckIcon('🧠');
      }
    } else {
      setDeckName(file?.name?.replace(/\.[^.]+$/, '') || 'Nuevo mazo');
      setDeckIcon('🧠');
    }
    setConfirmModal(true);
  };

  // ── Save to DB ──
  const saveToLibrary = async () => {
    if (!user || cards.length === 0) return;
    setSaving(true);
    try {
      let finalDeckId = savedDeckId;

      if (!finalDeckId) {
        const { data: newDeck, error: deckErr } = await supabase
          .from('decks')
          .insert({ user_id: user.id, name: deckName.trim(), icon: deckIcon, card_count: 0 })
          .select('id')
          .single();
        if (deckErr || !newDeck) throw deckErr;
        finalDeckId = newDeck.id;
      } else {
        await supabase.from('decks').update({ name: deckName.trim(), icon: deckIcon }).eq('id', finalDeckId);
      }

      await supabase.from('cards').insert(
        cards.map(c => ({ deck_id: finalDeckId, front: c.front, back: c.back, type: c.type }))
      );

      const { data: dc } = await supabase.from('decks').select('card_count').eq('id', finalDeckId).maybeSingle();
      await supabase.from('decks').update({ card_count: (dc?.card_count || 0) + cards.length }).eq('id', finalDeckId);

      setConfirmModal(false);
      Alert.alert(
        'Mazo creado',
        `Se crearon ${cards.length} tarjetas en "${deckName.trim()}".`,
        [
          { text: 'Quedarme', style: 'cancel' },
          { text: 'Ir a Biblioteca', onPress: () => router.push('/(tabs)/library') },
        ]
      );
    } catch (_) {
      Alert.alert('Error', 'No se pudo guardar el mazo');
    } finally {
      setSaving(false);
    }
  };

  const isAnalyzing = phase === 'analyzing';
  const isGenerating = phase === 'generating';
  const isReview = phase === 'review';
  const isRunning = isAnalyzing || isGenerating;

  const step1Active = phase !== 'idle' || file !== null;
  const step2Active = isAnalyzing || isGenerating || isReview;
  const step3Active = isGenerating || isReview;

  return (
    <View style={styles.root}>
      <View style={styles.header}>
        <TouchableOpacity onPress={() => router.back()} hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }} style={styles.headerBtn}>
          <ChevronLeft size={26} color={L.text} strokeWidth={2.5} />
        </TouchableOpacity>
        <Text style={styles.headerTitle}>Importar con IA</Text>
        <TouchableOpacity hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }} style={styles.headerBtn}>
          <Settings size={22} color={L.text} strokeWidth={2} />
        </TouchableOpacity>
      </View>

      <ScrollView
        style={styles.scroll}
        contentContainerStyle={styles.scrollContent}
        showsVerticalScrollIndicator={false}
      >
        {/* ── Step 1: Select file ── */}
        <View style={styles.stepRow}>
          <StepBadge n={1} active={true} />
          <Text style={styles.stepLabel}>Selecciona tu archivo</Text>
        </View>

        <TouchableOpacity
          onPress={pickFile}
          activeOpacity={0.8}
          disabled={isRunning || isReview}
          style={[styles.fileCard, file && styles.fileCardPicked]}
        >
          {file ? (
            <>
              <View style={styles.fileIconWrap}>
                <FileText size={26} color={L.pdfRed} strokeWidth={1.8} />
              </View>
              <View style={styles.fileInfo}>
                <Text style={styles.fileName} numberOfLines={1}>{file.name}</Text>
                <Text style={styles.fileSize}>{formatBytes(file.size)}</Text>
              </View>
              <View style={styles.fileCheck}>
                <Check size={18} color={L.stepText} strokeWidth={3} />
              </View>
            </>
          ) : (
            <View style={styles.fileEmpty}>
              <FileText size={32} color={L.textMuted} strokeWidth={1.5} />
              <Text style={styles.fileEmptyText}>Toca para seleccionar un archivo</Text>
              <Text style={styles.fileEmptyHint}>PDF, DOCX o TXT</Text>
            </View>
          )}
        </TouchableOpacity>

        {/* ── Step 2: Analyzing ── */}
        <View style={[styles.stepRow, { marginTop: 28 }]}>
          <StepBadge n={2} active={step2Active} />
          <View style={{ flex: 1 }}>
            <Text style={[styles.stepLabel, !step2Active && styles.stepLabelMuted]}>
              {isAnalyzing ? 'Analizando contenido...' : isReview || isGenerating ? 'Contenido analizado' : 'Analizando contenido...'}
            </Text>
            {step2Active && <Text style={styles.stepHint}>Detectando temas y conceptos clave</Text>}
          </View>
        </View>

        {step2Active && (
          <View style={styles.progressWrap}>
            <ProgressBar progress={progress1} animated={isAnalyzing} />
          </View>
        )}

        {/* ── Step 3: Generating ── */}
        <View style={[styles.stepRow, { marginTop: step2Active ? 36 : 28 }]}>
          <StepBadge n={3} active={step3Active} />
          <View style={{ flex: 1 }}>
            <Text style={[styles.stepLabel, !step3Active && styles.stepLabelMuted]}>
              {isGenerating ? 'Generando tarjetas inteligentes...' : isReview ? 'Tarjetas generadas' : 'Generando tarjetas inteligentes...'}
            </Text>
            {step3Active && <Text style={styles.stepHint}>Creando tarjetas adaptadas a tu estudio</Text>}
          </View>
        </View>

        {isGenerating && (
          <View style={styles.progressWrap}>
            <ProgressBar progress={progress2} animated={isGenerating} />
          </View>
        )}

        {/* ── Review: all cards with delete ── */}
        {isReview && (
          <View style={[styles.previewSection, { marginTop: 28 }]}>
            <View style={styles.countRow}>
              <Sparkles size={22} color={L.primary} strokeWidth={2} />
              <Text style={styles.countText}>{cards.length} tarjetas generadas</Text>
            </View>
            <Text style={styles.reviewHint}>Revisa las tarjetas. Toca el icono de papelera para eliminar las que no quieras guardar.</Text>
            <View style={styles.cardList}>
              {cards.map((card, i) => (
                <View key={i} style={styles.reviewCard}>
                  <View style={styles.reviewCardContent}>
                    <Text style={styles.reviewFront} numberOfLines={3}>{card.front}</Text>
                    <Text style={styles.reviewBack} numberOfLines={2}>{card.back}</Text>
                  </View>
                  <TouchableOpacity
                    onPress={() => deleteCard(i)}
                    style={styles.deleteBtn}
                    hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}
                  >
                    <Trash2 size={18} color={L.pdfRed} strokeWidth={2} />
                  </TouchableOpacity>
                </View>
              ))}
            </View>
            {cards.length === 0 && (
              <View style={styles.allDeleted}>
                <Text style={styles.allDeletedText}>Eliminaste todas las tarjetas. Vuelve a importar para generar nuevas.</Text>
              </View>
            )}
          </View>
        )}

        {/* ── Error ── */}
        {error.length > 0 && (
          <View style={styles.errorBox}>
            <Text style={styles.errorText}>{error}</Text>
          </View>
        )}

        <View style={{ height: 120 }} />
      </ScrollView>

      {/* ── Bottom CTA ── */}
      <View style={styles.footer}>
        {isReview ? (
          <TouchableOpacity
            onPress={openConfirm}
            disabled={cards.length === 0}
            activeOpacity={0.9}
            style={[styles.ctaBtn, cards.length === 0 && styles.ctaBtnDisabled]}
          >
            <Text style={styles.ctaBtnText}>Guardar en biblioteca ({cards.length})</Text>
          </TouchableOpacity>
        ) : (
          <TouchableOpacity
            onPress={runImport}
            disabled={!file || isRunning}
            activeOpacity={0.9}
            style={[styles.ctaBtn, (!file || isRunning) && styles.ctaBtnDisabled]}
          >
            <Text style={styles.ctaBtnText}>
              {isRunning ? 'Procesando...' : 'Importar con IA'}
            </Text>
          </TouchableOpacity>
        )}
      </View>

      {/* ── Confirm / Save Modal ── */}
      <Modal visible={confirmModal} animationType="slide" transparent onRequestClose={() => setConfirmModal(false)}>
        <View style={styles.modalOverlay}>
          <View style={styles.modalSheet}>
            <View style={styles.modalHandle} />
            <View style={styles.modalHeader}>
              <Text style={styles.modalTitle}>Guardar en biblioteca</Text>
              <TouchableOpacity onPress={() => setConfirmModal(false)} hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}>
                <X size={22} color={L.textSub} strokeWidth={2} />
              </TouchableOpacity>
            </View>

            <View style={styles.confirmSummary}>
              <View style={styles.confirmIcon}>
                <BookOpen size={28} color={L.primary} strokeWidth={2} />
              </View>
              <Text style={styles.confirmText}>
                Se crearán <Text style={styles.confirmBold}>{cards.length}</Text> tarjetas en el mazo.
              </Text>
            </View>

            <Text style={styles.inputLabel}>Nombre del mazo</Text>
            <TextInput
              style={styles.textInput}
              placeholder="Ej. Biología Celular"
              placeholderTextColor={L.textMuted}
              value={deckName}
              onChangeText={setDeckName}
            />

            <Text style={styles.inputLabel}>Ícono</Text>
            <ScrollView horizontal showsHorizontalScrollIndicator={false} style={styles.emojiScroll} contentContainerStyle={styles.emojiList}>
              {EMOJIS.map(e => (
                <TouchableOpacity key={e} onPress={() => setDeckIcon(e)} style={[styles.emojiBtn, deckIcon === e && styles.emojiBtnActive]}>
                  <Text style={styles.emojiOption}>{e}</Text>
                </TouchableOpacity>
              ))}
            </ScrollView>

            <TouchableOpacity
              onPress={saveToLibrary}
              disabled={saving || !deckName.trim() || cards.length === 0}
              activeOpacity={0.85}
              style={[styles.saveBtn, (saving || !deckName.trim() || cards.length === 0) && styles.saveBtnDisabled]}
            >
              <Text style={styles.saveBtnText}>{saving ? 'Guardando...' : `CREAR MAZO CON ${cards.length} TARJETAS`}</Text>
            </TouchableOpacity>
          </View>
        </View>
      </Modal>
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: L.bg },
  header: {
    flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between',
    paddingTop: 56, paddingHorizontal: Spacing.lg, paddingBottom: 14,
    backgroundColor: L.card, borderBottomWidth: 1, borderBottomColor: L.border,
  },
  headerBtn: { width: 36, height: 36, justifyContent: 'center', alignItems: 'center' },
  headerTitle: { fontFamily: 'Nunito-Bold', fontSize: FontSize.md, fontWeight: '700', color: L.text },
  scroll: { flex: 1 },
  scrollContent: { paddingHorizontal: Spacing.lg, paddingTop: 28 },
  stepRow: { flexDirection: 'row', alignItems: 'flex-start', gap: 12, marginBottom: 12 },
  stepLabel: { fontFamily: 'Nunito-Bold', fontSize: FontSize.md, fontWeight: '700', color: L.text, lineHeight: 26 },
  stepLabelMuted: { color: L.textMuted },
  stepHint: { fontFamily: 'Nunito-Regular', fontSize: FontSize.sm, color: L.textSub, marginTop: 2 },
  fileCard: {
    flexDirection: 'row', alignItems: 'center',
    backgroundColor: L.card, borderRadius: Radius.lg,
    borderWidth: 1.5, borderColor: L.border,
    padding: Spacing.md, gap: 12, minHeight: 70,
  },
  fileCardPicked: { borderColor: L.border },
  fileIconWrap: { width: 48, height: 48, borderRadius: 10, backgroundColor: L.pdfRedLight, justifyContent: 'center', alignItems: 'center' },
  fileInfo: { flex: 1 },
  fileName: { fontFamily: 'Nunito-Bold', fontSize: FontSize.base, fontWeight: '700', color: L.text },
  fileSize: { fontFamily: 'Nunito-Regular', fontSize: FontSize.sm, color: L.textSub, marginTop: 2 },
  fileCheck: { width: 32, height: 32, borderRadius: 16, backgroundColor: L.success, justifyContent: 'center', alignItems: 'center' },
  fileEmpty: { flex: 1, alignItems: 'center', justifyContent: 'center', paddingVertical: 24, gap: 8 },
  fileEmptyText: { fontFamily: 'Nunito-Bold', fontSize: FontSize.base, fontWeight: '700', color: L.textSub },
  fileEmptyHint: { fontFamily: 'Nunito-Regular', fontSize: FontSize.sm, color: L.textMuted },
  progressWrap: { paddingHorizontal: 2, marginTop: 4, marginBottom: 8 },
  previewSection: { gap: Spacing.md },
  countRow: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  countText: { fontFamily: 'Nunito-Bold', fontSize: FontSize.md, fontWeight: '700', color: L.text },
  reviewHint: { fontFamily: 'Nunito-Regular', fontSize: FontSize.sm, color: L.textSub, lineHeight: 20 },
  cardList: { gap: Spacing.sm },
  reviewCard: {
    flexDirection: 'row', alignItems: 'center',
    backgroundColor: L.card, borderRadius: Radius.lg,
    borderWidth: 1, borderColor: L.previewBorder,
    padding: Spacing.md, gap: Spacing.sm,
  },
  reviewCardContent: { flex: 1, gap: 4 },
  reviewFront: { fontFamily: 'Nunito-Bold', fontSize: FontSize.sm, fontWeight: '700', color: L.text, lineHeight: 20 },
  reviewBack: { fontFamily: 'Nunito-Regular', fontSize: FontSize.xs, color: L.textSub, lineHeight: 18 },
  deleteBtn: { width: 36, height: 36, borderRadius: 10, backgroundColor: '#FEE2E2', justifyContent: 'center', alignItems: 'center' },
  allDeleted: { backgroundColor: '#FEE2E2', borderRadius: Radius.lg, padding: Spacing.lg, alignItems: 'center' },
  allDeletedText: { fontFamily: 'Nunito-Regular', fontSize: FontSize.sm, color: '#DC2626', textAlign: 'center' },
  errorBox: { backgroundColor: '#FEE2E2', borderRadius: Radius.lg, borderWidth: 1, borderColor: '#FECACA', padding: Spacing.md, marginTop: Spacing.md },
  errorText: { fontFamily: 'Nunito-Regular', fontSize: FontSize.sm, color: '#DC2626', lineHeight: 20 },
  footer: {
    position: 'absolute', bottom: 0, left: 0, right: 0,
    backgroundColor: L.bg, borderTopWidth: 1, borderTopColor: L.border,
    paddingHorizontal: Spacing.lg, paddingTop: 14, paddingBottom: 34,
  },
  ctaBtn: { backgroundColor: L.primary, borderRadius: Radius.xl, height: 56, justifyContent: 'center', alignItems: 'center' },
  ctaBtnDisabled: { backgroundColor: L.btnDisabled },
  ctaBtnText: { fontFamily: 'Nunito-ExtraBold', fontSize: FontSize.base, fontWeight: '800', color: '#FFFFFF', letterSpacing: 0.3 },
  modalOverlay: { flex: 1, justifyContent: 'flex-end', backgroundColor: 'rgba(0,0,0,0.45)' },
  modalSheet: { backgroundColor: L.card, borderTopLeftRadius: 24, borderTopRightRadius: 24, padding: Spacing.lg, paddingBottom: 40, maxHeight: '90%' },
  modalHandle: { width: 40, height: 4, borderRadius: 2, backgroundColor: L.border, alignSelf: 'center', marginBottom: Spacing.lg },
  modalHeader: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: Spacing.md },
  modalTitle: { fontFamily: 'Nunito-ExtraBold', fontSize: FontSize.lg, fontWeight: '800', color: L.text },
  confirmSummary: { flexDirection: 'row', alignItems: 'center', gap: Spacing.md, backgroundColor: L.primaryLight, borderRadius: Radius.lg, padding: Spacing.md, marginBottom: Spacing.md },
  confirmIcon: { width: 48, height: 48, borderRadius: 14, backgroundColor: 'rgba(91,63,222,0.12)', justifyContent: 'center', alignItems: 'center' },
  confirmText: { flex: 1, fontFamily: 'Nunito-Regular', fontSize: FontSize.base, color: L.text, lineHeight: 22 },
  confirmBold: { fontFamily: 'Nunito-ExtraBold', fontWeight: '800', color: L.primary },
  inputLabel: { fontFamily: 'Nunito-Bold', fontSize: FontSize.sm, fontWeight: '700', color: L.textSub, marginBottom: 6, marginTop: Spacing.md },
  textInput: { borderWidth: 1.5, borderColor: L.border, borderRadius: 12, paddingHorizontal: Spacing.md, paddingVertical: 12, fontFamily: 'Nunito-Regular', fontSize: FontSize.base, color: L.text, backgroundColor: L.bg },
  emojiScroll: { marginBottom: Spacing.xs },
  emojiList: { gap: Spacing.sm, paddingVertical: 4 },
  emojiBtn: { width: 44, height: 44, borderRadius: 12, justifyContent: 'center', alignItems: 'center', backgroundColor: L.bg },
  emojiBtnActive: { backgroundColor: L.primaryLight, borderWidth: 2, borderColor: L.primary },
  emojiOption: { fontSize: 24 },
  saveBtn: { backgroundColor: L.primary, borderRadius: 14, height: 52, alignItems: 'center', justifyContent: 'center', marginTop: Spacing.lg },
  saveBtnDisabled: { opacity: 0.45 },
  saveBtnText: { color: '#FFFFFF', fontFamily: 'Nunito-Bold', fontSize: FontSize.base, fontWeight: '700', letterSpacing: 0.5 },
});
