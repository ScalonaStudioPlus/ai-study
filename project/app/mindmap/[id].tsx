import { useState, useEffect, useCallback } from 'react';
import {
  View, Text, StyleSheet, TouchableOpacity, ScrollView,
  Modal, TextInput, Alert, ActivityIndicator, Dimensions, Image,
} from 'react-native';
import { router, useLocalSearchParams } from 'expo-router';
import { supabase } from '@/lib/supabase';
import { Spacing, FontSize } from '@/constants/theme';
import { ChevronLeft, Save, Edit2, X } from 'lucide-react-native';

const D = {
  bg: '#0D0F1F',
  card: '#191B30',
  text: '#FFFFFF',
  textSoft: 'rgba(255,255,255,0.55)',
  textMuted: 'rgba(255,255,255,0.35)',
  purple: '#6C4FEE',
  green: '#58CC02',
  macaw: '#1CB0F6',
  cardinal: '#FF4B4B',
};

const { width } = Dimensions.get('window');

function encodeMermaid(mermaid: string): string {
  const bytes = new TextEncoder().encode(mermaid);
  let binary = '';
  for (const b of bytes) binary += String.fromCharCode(b);
  return btoa(binary);
}

function getMermaidImageUrl(mermaid: string): string {
  return `https://mermaid.ink/img/${encodeMermaid(mermaid)}?type=png&bgColor=0D0F1F&theme=dark`;
}

export default function MindMapScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const [mermaidCode, setMermaidCode] = useState('');
  const [loading, setLoading] = useState(true);
  const [artifactTitle, setArtifactTitle] = useState('Mapa Mental');
  const [saving, setSaving] = useState(false);
  const [editModal, setEditModal] = useState(false);
  const [editText, setEditText] = useState('');
  const [imageUrl, setImageUrl] = useState('');
  const [imageLoading, setImageLoading] = useState(false);
  const [imageError, setImageError] = useState(false);

  const load = useCallback(async () => {
    if (!id) return;
    try {
      const { data, error } = await supabase
        .from('notebook_artifacts')
        .select('title, metadata')
        .eq('id', id)
        .maybeSingle();
      if (error || !data) return;
      setArtifactTitle(data.title || 'Mapa Mental');
      const meta = data.metadata || {};
      const code = meta.mermaid || meta.mermaidCode || '';
      if (code) {
        setMermaidCode(code);
        setImageUrl(getMermaidImageUrl(code));
        setImageLoading(true);
      }
    } finally {
      setLoading(false);
    }
  }, [id]);

  useEffect(() => { load(); }, [load]);

  const reloadImage = () => {
    if (!mermaidCode) return;
    setImageLoading(true);
    setImageError(false);
    setImageUrl(getMermaidImageUrl(mermaidCode + '\n'));
  };

  const save = async () => {
    if (!id) return;
    setSaving(true);
    try {
      const { error } = await supabase
        .from('notebook_artifacts')
        .update({ metadata: { mermaid: mermaidCode } })
        .eq('id', id);
      if (error) throw error;
      Alert.alert('Guardado', 'Mapa mental guardado');
    } catch {
      Alert.alert('Error', 'No se pudo guardar');
    } finally {
      setSaving(false);
    }
  };

  const openEdit = () => {
    setEditText(mermaidCode);
    setEditModal(true);
  };

  const saveEdit = () => {
    if (!editText.trim()) return;
    setMermaidCode(editText.trim());
    setImageLoading(true);
    setImageError(false);
    setImageUrl(getMermaidImageUrl(editText.trim()));
    setEditModal(false);
  };

  if (loading) {
    return (
      <View style={s.root}>
        <View style={s.header}>
          <TouchableOpacity onPress={() => router.back()} hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}>
            <ChevronLeft size={24} color={D.text} strokeWidth={2.5} />
          </TouchableOpacity>
          <Text style={s.headerTitle}>Mapa Mental</Text>
          <View style={{ width: 36 }} />
        </View>
        <View style={s.loadingContainer}>
          <ActivityIndicator size="large" color={D.purple} />
        </View>
      </View>
    );
  }

  return (
    <View style={s.root}>
      <View style={s.header}>
        <TouchableOpacity onPress={() => router.back()} hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}>
          <ChevronLeft size={24} color={D.text} strokeWidth={2.5} />
        </TouchableOpacity>
        <Text style={s.headerTitle} numberOfLines={1}>{artifactTitle}</Text>
        <View style={s.headerActions}>
          <TouchableOpacity onPress={openEdit} hitSlop={{ top: 8, bottom: 8, left: 4, right: 4 }}>
            <Edit2 size={20} color={D.macaw} strokeWidth={2} />
          </TouchableOpacity>
          <TouchableOpacity onPress={save} disabled={saving} hitSlop={{ top: 8, bottom: 8, left: 4, right: 4 }}>
            <Save size={22} color={saving ? D.textMuted : D.green} strokeWidth={2} />
          </TouchableOpacity>
        </View>
      </View>

      {!mermaidCode ? (
        <View style={s.emptyContainer}>
          <Text style={s.emptyTitle}>No hay mapa mental</Text>
          <Text style={s.emptySub}>Este mapa mental aún no tiene contenido generado.</Text>
        </View>
      ) : (
        <ScrollView
          style={s.scroll}
          contentContainerStyle={s.scrollContent}
          showsVerticalScrollIndicator={false}
        >
          <View style={s.imageContainer}>
            {imageLoading && !imageError && (
              <View style={s.imageLoading}>
                <ActivityIndicator size="large" color={D.purple} />
                <Text style={s.imageLoadingText}>Renderizando mapa mental...</Text>
              </View>
            )}
            {imageError ? (
              <View style={s.imageErrorContainer}>
                <Text style={s.imageErrorText}>No se pudo renderizar el mapa</Text>
                <TouchableOpacity onPress={reloadImage} style={s.retryBtn}>
                  <Text style={s.retryBtnText}>Reintentar</Text>
                </TouchableOpacity>
              </View>
            ) : (
              imageUrl ? (
                <Image
                  source={{ uri: imageUrl }}
                  style={s.mermaidImage}
                  resizeMode="contain"
                  onLoad={() => { setImageLoading(false); setImageError(false); }}
                  onError={() => { setImageLoading(false); setImageError(true); }}
                />
              ) : null
            )}
          </View>
        </ScrollView>
      )}

      <Modal visible={editModal} animationType="slide" transparent onRequestClose={() => setEditModal(false)}>
        <View style={s.overlay}>
          <View style={s.sheet}>
            <View style={s.handle} />
            <View style={s.sheetHeader}>
              <Text style={s.sheetTitle}>Editar código Mermaid</Text>
              <TouchableOpacity onPress={() => setEditModal(false)} hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}>
                <X size={22} color={D.textSoft} />
              </TouchableOpacity>
            </View>
            <Text style={s.editHint}>
              Edita el código del mapa mental. Usa la sintaxis mindmap de Mermaid.
            </Text>
            <TextInput
              style={s.codeInput}
              value={editText}
              onChangeText={setEditText}
              placeholder={'mindmap\n  root((Tema))\n    Rama'}
              placeholderTextColor={D.textMuted}
              multiline
              numberOfLines={12}
              textAlignVertical="top"
              autoCapitalize="none"
              autoCorrect={false}
            />
            <TouchableOpacity
              onPress={saveEdit}
              disabled={!editText.trim()}
              style={[s.saveBtn, !editText.trim() && { opacity: 0.4 }]}
            >
              <Text style={s.saveBtnText}>ACTUALIZAR MAPA</Text>
            </TouchableOpacity>
          </View>
        </View>
      </Modal>
    </View>
  );
}

const s = StyleSheet.create({
  root: { flex: 1, backgroundColor: D.bg },
  header: {
    flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between',
    paddingHorizontal: Spacing.lg, paddingTop: 55, paddingBottom: Spacing.sm,
  },
  headerTitle: { flex: 1, fontFamily: 'Nunito-ExtraBold', fontSize: FontSize.lg, fontWeight: '800', color: D.text, textAlign: 'center', marginHorizontal: Spacing.sm },
  headerActions: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  loadingContainer: { flex: 1, justifyContent: 'center', alignItems: 'center' },
  scroll: { flex: 1 },
  scrollContent: { padding: Spacing.md, paddingBottom: 60, alignItems: 'center' },
  imageContainer: { width: '100%', alignItems: 'center', justifyContent: 'center', minHeight: 400 },
  mermaidImage: { width: width - Spacing.md * 2, height: (width - Spacing.md * 2) * 1.2 },
  imageLoading: { position: 'absolute', top: 0, left: 0, right: 0, bottom: 0, justifyContent: 'center', alignItems: 'center', zIndex: 10 },
  imageLoadingText: { fontFamily: 'Nunito-Regular', fontSize: FontSize.sm, color: D.textSoft, marginTop: Spacing.sm },
  imageErrorContainer: { padding: 40, alignItems: 'center', gap: Spacing.md },
  imageErrorText: { fontFamily: 'Nunito-Bold', fontSize: FontSize.base, fontWeight: '700', color: D.textSoft },
  retryBtn: { backgroundColor: D.purple, borderRadius: 12, paddingHorizontal: 20, paddingVertical: 10 },
  retryBtnText: { fontFamily: 'Nunito-Bold', fontSize: FontSize.sm, fontWeight: '700', color: '#fff' },
  emptyContainer: { flex: 1, justifyContent: 'center', alignItems: 'center', padding: 40 },
  emptyTitle: { fontFamily: 'Nunito-ExtraBold', fontSize: FontSize.lg, fontWeight: '800', color: D.text, marginBottom: 8 },
  emptySub: { fontFamily: 'Nunito-Regular', fontSize: FontSize.sm, color: D.textSoft, textAlign: 'center', lineHeight: 18 },
  overlay: { flex: 1, justifyContent: 'flex-end', backgroundColor: 'rgba(0,0,0,0.6)' },
  sheet: { backgroundColor: D.card, borderTopLeftRadius: 24, borderTopRightRadius: 24, padding: Spacing.lg, paddingBottom: 40 },
  handle: { width: 40, height: 4, borderRadius: 2, backgroundColor: 'rgba(255,255,255,0.15)', alignSelf: 'center', marginBottom: Spacing.lg },
  sheetHeader: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: Spacing.sm },
  sheetTitle: { fontFamily: 'Nunito-ExtraBold', fontSize: FontSize.lg, fontWeight: '800', color: D.text },
  editHint: { fontFamily: 'Nunito-Regular', fontSize: FontSize.xs, color: D.textMuted, marginBottom: Spacing.md, lineHeight: 16 },
  codeInput: {
    borderWidth: 1.5, borderColor: 'rgba(255,255,255,0.1)', borderRadius: 12,
    paddingHorizontal: Spacing.md, paddingVertical: 12,
    fontFamily: 'Nunito-Regular', fontSize: 13, color: D.text,
    backgroundColor: 'rgba(255,255,255,0.04)',
    minHeight: 240,
  },
  saveBtn: { backgroundColor: D.purple, borderRadius: 14, height: 52, alignItems: 'center', justifyContent: 'center', marginTop: Spacing.lg },
  saveBtnText: { color: '#fff', fontFamily: 'Nunito-Bold', fontSize: FontSize.base, fontWeight: '700', letterSpacing: 0.5 },
});
