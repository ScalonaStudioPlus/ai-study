import { useState, useEffect, useCallback, useRef } from 'react';
import {
  View, Text, StyleSheet, ScrollView, TouchableOpacity,
  TextInput, Alert, Platform, KeyboardAvoidingView, Image,
  PanResponder, Dimensions, Modal, LayoutChangeEvent,
} from 'react-native';
import { useLocalSearchParams, router } from 'expo-router';
import * as ImagePicker from 'expo-image-picker';
import { Audio } from 'expo-av';
import { supabase } from '@/lib/supabase';
import { useAuth } from '@/contexts/AuthContext';
import { Spacing, FontSize } from '@/constants/theme';
import {
  X, Check, Hand, Repeat2, Code, Image as ImageIcon,
  Camera, Mic, Bold, Italic, Underline, List, Link2,
  Quote, Strikethrough, Plus, ChevronDown, Square,
} from 'lucide-react-native';

// ── Palette ──
const L = {
  bg: '#F2F2F7', card: '#FFFFFF', text: '#1C1C1E', textSub: '#8E8E93',
  textMuted: '#C7C7CC', border: '#E5E7EB', divider: '#F0F0F5',
  primary: '#5B3FDE', primaryText: '#FFFFFF', checkBlue: '#007AFF',
  tagBg: '#EFEFEF', tagText: '#3C3C43', recording: '#FF3B30', toolbarBg: '#FAFAFA',
  maskFill: '#FFB800', maskBorder: '#E6A800',
};

interface Deck { id: string; name: string; icon: string; }
interface Mask { x: number; y: number; w: number; h: number; label: string; }

const CARD_TYPES = [
  { value: 'basic',   label: 'Básica',  Icon: Hand },
  { value: 'reverse', label: 'Reversa', Icon: Repeat2 },
  { value: 'cloze',   label: 'Cloze',   Icon: Code },
  { value: 'image',   label: 'Imagen',  Icon: ImageIcon },
] as const;
type CardType = typeof CARD_TYPES[number]['value'];

// ── Format buttons (insert HTML at cursor) ──
const FORMAT_BUTTONS = [
  { id: 'bold',      Icon: Bold,        before: '<b>',  after: '</b>',  placeholder: 'texto' },
  { id: 'italic',    Icon: Italic,      before: '<i>',  after: '</i>',  placeholder: 'texto' },
  { id: 'underline', Icon: Underline,   before: '<u>',  after: '</u>',  placeholder: 'texto' },
  { id: 'strike',    Icon: Strikethrough, before: '<s>',  after: '</s>',  placeholder: 'texto' },
  { id: 'list',      Icon: List,        before: '\n• ', after: '',       placeholder: 'item' },
  { id: 'quote',     Icon: Quote,       before: '\n> ', after: '',       placeholder: 'cita' },
  { id: 'link',      Icon: Link2,        before: '<a href="url">', after: '</a>', placeholder: 'texto' },
  { id: 'code',      Icon: Code,        before: '<code>', after: '</code>', placeholder: 'código' },
] as const;

// ── Field editor with toolbar (inserts at cursor) ──
function FieldEditor({
  value, onChangeText, placeholder, minHeight = 100, images, onAddImage, onRemoveImage,
}: {
  value: string; onChangeText: (t: string) => void; placeholder: string;
  minHeight?: number; images: string[]; onAddImage: () => void; onRemoveImage: (i: number) => void;
}) {
  const inputRef = useRef<TextInput>(null);
  const selRef = useRef({ start: value.length, end: value.length });

  const onSelectionChange = (e: any) => {
    selRef.current = { start: e.nativeEvent.selection.start, end: e.nativeEvent.selection.end };
  };

  const applyFormat = (before: string, after: string, ph: string) => {
    const { start, end } = selRef.current;
    const selected = value.substring(start, end);
    const replacement = before + (selected || ph) + after;
    const newValue = value.substring(0, start) + replacement + value.substring(end);
    onChangeText(newValue);
    setTimeout(() => {
      const pos = start + before.length + (selected || ph).length;
      selRef.current = { start: pos, end: pos };
      inputRef.current?.setNativeProps({ selection: { start: pos, end: pos } });
    }, 0);
  };

  return (
    <View style={feStyles.card}>
      <TextInput
        ref={inputRef}
        style={[feStyles.input, { minHeight }]}
        value={value}
        onChangeText={onChangeText}
        onSelectionChange={onSelectionChange}
        placeholder={placeholder}
        placeholderTextColor={L.textMuted}
        multiline
        textAlignVertical="top"
      />
      {images.length > 0 && (
        <ScrollView horizontal showsHorizontalScrollIndicator={false} style={feStyles.imgScroll} contentContainerStyle={feStyles.imgList}>
          {images.map((uri, i) => (
            <View key={i} style={feStyles.imgWrap}>
              <Image source={{ uri }} style={feStyles.img} resizeMode="cover" />
              <TouchableOpacity onPress={() => onRemoveImage(i)} style={feStyles.imgRemove} hitSlop={{ top: 6, bottom: 6, left: 6, right: 6 }}>
                <X size={12} color="#FFF" strokeWidth={3} />
              </TouchableOpacity>
            </View>
          ))}
        </ScrollView>
      )}
      <View style={feStyles.toolbar}>
        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={feStyles.toolbarScroll}>
          {FORMAT_BUTTONS.map(({ id, Icon, before, after, placeholder: ph }) => (
            <TouchableOpacity key={id} onPress={() => applyFormat(before, after, ph)} style={feStyles.toolBtn} hitSlop={{ top: 4, bottom: 4, left: 2, right: 2 }}>
              <Icon size={18} color={L.textSub} strokeWidth={1.8} />
            </TouchableOpacity>
          ))}
        </ScrollView>
        <View style={feStyles.toolbarRight}>
          <TouchableOpacity onPress={onAddImage} style={feStyles.toolBtn} hitSlop={{ top: 4, bottom: 4, left: 2, right: 2 }}>
            <Camera size={18} color={L.primary} strokeWidth={1.8} />
          </TouchableOpacity>
        </View>
      </View>
    </View>
  );
}

const feStyles = StyleSheet.create({
  card: { backgroundColor: L.card, borderRadius: 14, borderWidth: 1.5, borderColor: L.border, overflow: 'hidden' },
  input: { paddingHorizontal: Spacing.md, paddingTop: 14, paddingBottom: 8, fontFamily: 'Nunito-Regular', fontSize: FontSize.base, color: L.text, lineHeight: 22 },
  imgScroll: { maxHeight: 100 },
  imgList: { paddingHorizontal: Spacing.md, paddingBottom: Spacing.sm, gap: 8 },
  imgWrap: { position: 'relative' },
  img: { width: 80, height: 80, borderRadius: 10 },
  imgRemove: { position: 'absolute', top: 4, right: 4, width: 20, height: 20, borderRadius: 10, backgroundColor: 'rgba(0,0,0,0.6)', justifyContent: 'center', alignItems: 'center' },
  toolbar: { flexDirection: 'row', alignItems: 'center', paddingHorizontal: Spacing.sm, paddingVertical: 6, borderTopWidth: 1, borderTopColor: L.divider, backgroundColor: L.toolbarBg },
  toolbarScroll: { gap: 2, alignItems: 'center' },
  toolbarRight: { borderLeftWidth: 1, borderLeftColor: L.divider, marginLeft: 4, paddingLeft: 4 },
  toolBtn: { padding: 6, borderRadius: 6 },
});

// ── Image Occlusion Editor ──
function OcclusionEditor({ imageUri, masks, onChangeMask }: {
  imageUri: string; masks: Mask[]; onChangeMask: (m: Mask[]) => void;
}) {
  const [imgLayout, setImgLayout] = useState({ width: 0, height: 0 });
  const [draggingIdx, setDraggingIdx] = useState(-1);
  const [resizingIdx, setResizingIdx] = useState(-1);
  const [editingIdx, setEditingIdx] = useState(-1);
  const [labelInput, setLabelInput] = useState('');

  const onImageLayout = (e: LayoutChangeEvent) => {
    const { width, height } = e.nativeEvent.layout;
    setImgLayout({ width, height });
  };

  const panResponder = useRef(
    PanResponder.create({
      onStartShouldSetPanResponder: () => true,
      onMoveShouldSetPanResponder: () => true,
      onPanResponderGrant: (e) => {
        if (!imgLayout.width) return;
        const x = (e.nativeEvent.locationX / imgLayout.width) * 100;
        const y = (e.nativeEvent.locationY / imgLayout.height) * 100;
        // Check if touching an existing mask's resize handle
        for (let i = masks.length - 1; i >= 0; i--) {
          const m = masks[i];
          const hx = (m.x + m.w) * imgLayout.width / 100;
          const hy = (m.y + m.h) * imgLayout.height / 100;
          if (Math.abs(e.nativeEvent.locationX - hx) < 24 && Math.abs(e.nativeEvent.locationY - hy) < 24) {
            setResizingIdx(i);
            return;
          }
        }
        // Check if touching inside an existing mask (drag)
        for (let i = masks.length - 1; i >= 0; i--) {
          const m = masks[i];
          if (x >= m.x && x <= m.x + m.w && y >= m.y && y <= m.y + m.h) {
            setDraggingIdx(i);
            return;
          }
        }
        // Create new mask
        const newMask: Mask = { x, y, w: 8, h: 8, label: `Oculto ${masks.length + 1}` };
        onChangeMask([...masks, newMask]);
        setResizingIdx(masks.length);
      },
      onPanResponderMove: (e, g) => {
        if (!imgLayout.width) return;
        const dx = (g.dx / imgLayout.width) * 100;
        const dy = (g.dy / imgLayout.height) * 100;
        if (resizingIdx >= 0) {
          const updated = [...masks];
          const m = { ...updated[resizingIdx] };
          m.w = Math.max(3, m.w + dx);
          m.h = Math.max(3, m.h + dy);
          updated[resizingIdx] = m;
          onChangeMask(updated);
        } else if (draggingIdx >= 0) {
          const updated = [...masks];
          const m = { ...updated[draggingIdx] };
          m.x = Math.max(0, Math.min(100 - m.w, m.x + dx));
          m.y = Math.max(0, Math.min(100 - m.h, m.y + dy));
          updated[draggingIdx] = m;
          onChangeMask(updated);
        }
      },
      onPanResponderRelease: () => {
        setDraggingIdx(-1);
        setResizingIdx(-1);
      },
    })
  ).current;

  const removeMask = (i: number) => onChangeMask(masks.filter((_, idx) => idx !== i));

  const saveLabel = () => {
    if (editingIdx >= 0 && labelInput.trim()) {
      const updated = [...masks];
      updated[editingIdx] = { ...updated[editingIdx], label: labelInput.trim() };
      onChangeMask(updated);
    }
    setEditingIdx(-1);
    setLabelInput('');
  };

  return (
    <View style={occStyles.container}>
      <Text style={occStyles.hint}>Toca la imagen para crear una máscara. Arrástrala para moverla, usa la esquina para redimensionar.</Text>
      <View style={occStyles.imgWrap} onLayout={onImageLayout} {...panResponder.panHandlers}>
        <Image source={{ uri: imageUri }} style={occStyles.img} resizeMode="contain" />
        {imgLayout.width > 0 && masks.map((m, i) => (
          <View
            key={i}
            style={[occStyles.mask, {
              left: `${m.x}%`, top: `${m.y}%`, width: `${m.w}%`, height: `${m.h}%`,
            }]}
          >
            <Text style={occStyles.maskLabel}>{m.label}</Text>
            <TouchableOpacity onPress={() => removeMask(i)} style={occStyles.maskDel} hitSlop={{ top: 6, bottom: 6, left: 6, right: 6 }}>
              <X size={10} color="#FFF" strokeWidth={3} />
            </TouchableOpacity>
            <View style={occStyles.resizeHandle} />
          </View>
        ))}
      </View>
      {masks.length > 0 && (
        <View style={occStyles.maskList}>
          <Text style={occStyles.maskListTitle}>Máscaras ({masks.length})</Text>
          {masks.map((m, i) => (
            <View key={i} style={occStyles.maskItem}>
              <View style={occStyles.maskDot} />
              {editingIdx === i ? (
                <TextInput
                  style={occStyles.labelInput}
                  value={labelInput}
                  onChangeText={setLabelInput}
                  onSubmitEditing={saveLabel}
                  autoFocus
                />
              ) : (
                <TouchableOpacity onPress={() => { setEditingIdx(i); setLabelInput(m.label); }} style={{ flex: 1 }}>
                  <Text style={occStyles.maskItemLabel}>{m.label}</Text>
                </TouchableOpacity>
              )}
              <TouchableOpacity onPress={() => removeMask(i)} hitSlop={{ top: 6, bottom: 6, left: 6, right: 6 }}>
                <X size={16} color={L.textSub} strokeWidth={2} />
              </TouchableOpacity>
            </View>
          ))}
        </View>
      )}
    </View>
  );
}

const occStyles = StyleSheet.create({
  container: { gap: Spacing.md },
  hint: { fontFamily: 'Nunito-Regular', fontSize: FontSize.sm, color: L.textSub, lineHeight: 20 },
  imgWrap: { position: 'relative', borderRadius: 14, overflow: 'hidden', backgroundColor: '#000' },
  img: { width: '100%', height: 280, borderRadius: 14 },
  mask: {
    position: 'absolute', backgroundColor: L.maskFill, borderColor: L.maskBorder,
    borderWidth: 2, borderRadius: 4, justifyContent: 'center', alignItems: 'center',
  },
  maskLabel: { fontFamily: 'Nunito-Bold', fontSize: 11, fontWeight: '700', color: '#1C1C1E' },
  maskDel: { position: 'absolute', top: 2, right: 2, width: 18, height: 18, borderRadius: 9, backgroundColor: 'rgba(0,0,0,0.6)', justifyContent: 'center', alignItems: 'center' },
  resizeHandle: { position: 'absolute', bottom: -6, right: -6, width: 16, height: 16, borderRadius: 8, backgroundColor: L.primary, borderWidth: 2, borderColor: '#FFF' },
  maskList: { backgroundColor: L.card, borderRadius: 14, borderWidth: 1.5, borderColor: L.border, padding: Spacing.md, gap: 8 },
  maskListTitle: { fontFamily: 'Nunito-Bold', fontSize: FontSize.sm, fontWeight: '700', color: L.textSub },
  maskItem: { flexDirection: 'row', alignItems: 'center', gap: Spacing.sm, paddingVertical: 6 },
  maskDot: { width: 10, height: 10, borderRadius: 5, backgroundColor: L.maskFill },
  maskItemLabel: { flex: 1, fontFamily: 'Nunito-Regular', fontSize: FontSize.base, color: L.text },
  labelInput: { flex: 1, borderWidth: 1, borderColor: L.primary, borderRadius: 8, paddingHorizontal: 8, paddingVertical: 4, fontFamily: 'Nunito-Regular', fontSize: FontSize.base, color: L.text },
});

export default function AddCardScreen() {
  const { deckId, cardId } = useLocalSearchParams<{ deckId: string; cardId?: string }>();
  const { user } = useAuth();

  const [cardType, setCardType] = useState<CardType>('basic');
  const [front, setFront] = useState('');
  const [back, setBack] = useState('');
  const [clozeText, setClozeText] = useState('');
  const [decks, setDecks] = useState<Deck[]>([]);
  const [selectedDeckId, setSelectedDeckId] = useState(deckId || '');
  const [showDeckPicker, setShowDeckPicker] = useState(false);
  const [tags, setTags] = useState<string[]>([]);
  const [tagInput, setTagInput] = useState('');
  const [saving, setSaving] = useState(false);

  const [frontImages, setFrontImages] = useState<string[]>([]);
  const [backImages, setBackImages] = useState<string[]>([]);

  // Occlusion
  const [occlusionImage, setOcclusionImage] = useState<string>('');
  const [occlusionMasks, setOcclusionMasks] = useState<Mask[]>([]);

  // Audio
  const [recording, setRecording] = useState<Audio.Recording | null>(null);
  const [isRecording, setIsRecording] = useState(false);
  const [recordingFor, setRecordingFor] = useState<'front' | 'back' | null>(null);

  const selectedDeck = decks.find(d => d.id === selectedDeckId);

  const loadDecks = useCallback(async () => {
    if (!user) return;
    const { data } = await supabase.from('decks').select('id, name, icon').eq('user_id', user.id).order('name');
    if (data) setDecks(data);
  }, [user]);

  const loadCard = useCallback(async () => {
    if (!cardId) return;
    const { data } = await supabase.from('cards').select('*').eq('id', cardId).maybeSingle();
    if (!data) return;
    setCardType((data.type as CardType) || 'basic');
    setFront(data.front || ''); setBack(data.back || ''); setClozeText(data.cloze || '');
    setTags(data.tags || []); setFrontImages(data.front_images || []); setBackImages(data.back_images || []);
    setOcclusionImage(data.occlusion_image || '');
    setOcclusionMasks(data.occlusion_masks || []);
    if (data.deck_id) setSelectedDeckId(data.deck_id);
  }, [cardId]);

  useEffect(() => { loadDecks(); loadCard(); }, [loadDecks, loadCard]);

  useEffect(() => {
    (async () => {
      try { await Audio.requestPermissionsAsync(); } catch {}
      try { await Audio.setAudioModeAsync({ allowsRecordingIOS: true, playsInSilentModeIOS: true }); } catch {}
    })();
  }, []);

  const startRecording = async (target: 'front' | 'back') => {
    try {
      const perm = await Audio.getPermissionsAsync();
      if (!perm.granted) {
        const req = await Audio.requestPermissionsAsync();
        if (!req.granted) { Alert.alert('Permiso denegado', 'Necesitamos acceso al micrófono.'); return; }
      }
      await Audio.setAudioModeAsync({ allowsRecordingIOS: true, playsInSilentModeIOS: true });
      const rec = new Audio.Recording();
      await rec.prepareToRecordAsync(Audio.RecordingOptionsPresets.HIGH_QUALITY);
      await (rec as any).startRecordingAsync();
      setRecording(rec); setIsRecording(true); setRecordingFor(target);
    } catch (_) { Alert.alert('Error', 'No se pudo iniciar la grabación.'); }
  };

  const stopRecording = async () => {
    if (!recording) return;
    try {
      await recording.stopAndUnloadAsync();
      const uri = recording.getURI();
      if (uri) {
        const audioTag = ` 🎙️audio`;
        if (recordingFor === 'front') setFront(prev => prev + audioTag);
        else if (recordingFor === 'back') setBack(prev => prev + audioTag);
      }
      await Audio.setAudioModeAsync({ allowsRecordingIOS: false });
    } catch {} finally {
      setRecording(null); setIsRecording(false); setRecordingFor(null);
    }
  };

  const pickImage = async (target: 'front' | 'back') => {
    const result = await ImagePicker.launchImageLibraryAsync({ mediaTypes: ImagePicker.MediaTypeOptions.Images, allowsEditing: true, aspect: [4, 3], quality: 0.7 });
    if (result.canceled || !result.assets?.length) return;
    const uri = result.assets[0].uri;
    if (target === 'front') setFrontImages(prev => [...prev, uri]);
    else setBackImages(prev => [...prev, uri]);
  };

  const pickOcclusionImage = async () => {
    const result = await ImagePicker.launchImageLibraryAsync({ mediaTypes: ImagePicker.MediaTypeOptions.Images, allowsEditing: false, quality: 0.8 });
    if (result.canceled || !result.assets?.length) return;
    setOcclusionImage(result.assets[0].uri);
    setOcclusionMasks([]);
  };

  const removeImage = (target: 'front' | 'back', index: number) => {
    if (target === 'front') setFrontImages(prev => prev.filter((_, i) => i !== index));
    else setBackImages(prev => prev.filter((_, i) => i !== index));
  };

  const uploadImages = async (images: string[], cardId: string, field: 'front_images' | 'back_images') => {
    if (!images.length) return;
    const uploaded: string[] = [];
    for (let i = 0; i < images.length; i++) {
      const uri = images[i];
      if (uri.startsWith('http')) { uploaded.push(uri); continue; }
      try {
        const ext = uri.split('.').pop()?.toLowerCase() || 'jpg';
        const fileName = `${cardId}/${field}/${i}.${ext}`;
        const response = await fetch(uri as string);
        const blob = await response.blob();
        const { error } = await supabase.storage.from('card-images').upload(fileName, blob, { contentType: blob.type, upsert: true });
        if (!error) {
          const { data: pub } = supabase.storage.from('card-images').getPublicUrl(fileName);
          if (pub?.publicUrl) uploaded.push(pub.publicUrl);
        }
      } catch {}
    }
    if (uploaded.length) await supabase.from('cards').update({ [field]: uploaded }).eq('id', cardId);
  };

  const uploadOcclusionImage = async (cardId: string) => {
    if (!occlusionImage || occlusionImage.startsWith('http')) return;
    try {
      const ext = occlusionImage.split('.').pop()?.toLowerCase() || 'jpg';
      const fileName = `${cardId}/occlusion.${ext}`;
      const response = await fetch(occlusionImage as string);
      const blob = await response.blob();
      const { error } = await supabase.storage.from('card-images').upload(fileName, blob, { contentType: blob.type, upsert: true });
      if (!error) {
        const { data: pub } = supabase.storage.from('card-images').getPublicUrl(fileName);
        if (pub?.publicUrl) await supabase.from('cards').update({ occlusion_image: pub.publicUrl }).eq('id', cardId);
      }
    } catch {}
  };

  const canSave = (() => {
    if (!selectedDeckId) return false;
    if (cardType === 'image') return occlusionImage.length > 0 && back.trim().length > 0;
    return front.trim().length > 0 && back.trim().length > 0;
  })();

  const handleSave = async () => {
    if (!canSave || saving) return;
    setSaving(true);
    try {
      const payload: any = { deck_id: selectedDeckId, front: front.trim(), back: back.trim(), type: cardType, tags };
      if (cardType === 'cloze') payload.cloze = clozeText.trim();
      if (cardType === 'image') {
        payload.occlusion_image = occlusionImage.startsWith('http') ? occlusionImage : null;
        payload.occlusion_masks = occlusionMasks;
      }

      if (cardId) {
        await supabase.from('cards').update(payload).eq('id', cardId);
        await uploadImages(frontImages, cardId, 'front_images');
        await uploadImages(backImages, cardId, 'back_images');
        if (cardType === 'image') await uploadOcclusionImage(cardId);
      } else {
        const { data, error } = await supabase.from('cards').insert(payload).select().single();
        if (error || !data) throw error;
        const newCardId = data.id;
        await uploadImages(frontImages, newCardId, 'front_images');
        await uploadImages(backImages, newCardId, 'back_images');
        if (cardType === 'image') await uploadOcclusionImage(newCardId);
        const { data: dc } = await supabase.from('decks').select('card_count').eq('id', selectedDeckId).maybeSingle();
        await supabase.from('decks').update({ card_count: (dc?.card_count || 0) + 1 }).eq('id', selectedDeckId);
      }
      router.back();
    } catch (_) { Alert.alert('Error', 'No se pudo guardar la tarjeta.'); } finally { setSaving(false); }
  };

  const addTag = () => {
    const t = tagInput.trim().toLowerCase();
    if (t && !tags.includes(t)) setTags(prev => [...prev, t]);
    setTagInput('');
  };
  const removeTag = (tag: string) => setTags(prev => prev.filter(t => t !== tag));

  const AudioButton = ({ target }: { target: 'front' | 'back' }) => {
    const active = isRecording && recordingFor === target;
    return (
      <TouchableOpacity onPress={() => active ? stopRecording() : startRecording(target)} style={[feStyles.toolBtn, active && { backgroundColor: L.recording + '20' }]} hitSlop={{ top: 4, bottom: 4, left: 2, right: 2 }}>
        <Mic size={18} color={active ? L.recording : L.textSub} strokeWidth={1.8} />
      </TouchableOpacity>
    );
  };

  return (
    <KeyboardAvoidingView style={styles.root} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
      <View style={styles.header}>
        <TouchableOpacity onPress={() => router.back()} hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }} style={styles.headerSideBtn}>
          <X size={22} color={L.text} strokeWidth={2.5} />
        </TouchableOpacity>
        <Text style={styles.headerTitle}>{cardId ? 'Editar tarjeta' : 'Nueva tarjeta'}</Text>
        <TouchableOpacity onPress={handleSave} disabled={!canSave || saving} hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }} style={styles.headerSideBtn}>
          <Check size={24} color={canSave ? L.checkBlue : L.textMuted} strokeWidth={2.5} />
        </TouchableOpacity>
      </View>

      <ScrollView style={styles.scroll} contentContainerStyle={styles.scrollContent} keyboardShouldPersistTaps="handled" showsVerticalScrollIndicator={false}>
        <Text style={styles.sectionLabel}>Tipo de tarjeta</Text>
        <View style={styles.typeRow}>
          {CARD_TYPES.map(({ value, label, Icon }) => {
            const active = cardType === value;
            return (
              <TouchableOpacity key={value} onPress={() => setCardType(value)} activeOpacity={0.75} style={[styles.typeBox, active && styles.typeBoxActive]}>
                <View style={[styles.typeIconWrap, active && styles.typeIconWrapActive]}>
                  <Icon size={22} color={active ? L.primaryText : L.textSub} strokeWidth={1.8} />
                </View>
                <Text style={[styles.typeLabel, active && styles.typeLabelActive]}>{label}</Text>
              </TouchableOpacity>
            );
          })}
        </View>

        {cardType === 'image' ? (
          <>
            <Text style={styles.sectionLabel}>Imagen de ocultación</Text>
            {occlusionImage ? (
              <OcclusionEditor imageUri={occlusionImage} masks={occlusionMasks} onChangeMask={setOcclusionMasks} />
            ) : (
              <TouchableOpacity onPress={pickOcclusionImage} activeOpacity={0.8} style={styles.occPickerBtn}>
                <Square size={28} color={L.primary} strokeWidth={1.8} />
                <Text style={styles.occPickerText}>Seleccionar imagen</Text>
              </TouchableOpacity>
            )}
            {occlusionImage ? (
              <TouchableOpacity onPress={pickOcclusionImage} style={styles.changeImgBtn}>
                <Text style={styles.changeImgText}>Cambiar imagen</Text>
              </TouchableOpacity>
            ) : null}
            <Text style={styles.sectionLabel}>Respuesta</Text>
            <FieldEditor value={back} onChangeText={setBack} placeholder="Escribe la respuesta..." minHeight={64} images={[]} onAddImage={() => {}} onRemoveImage={() => {}} />
          </>
        ) : (
          <>
            <Text style={styles.sectionLabel}>Frente</Text>
            <FieldEditor value={front} onChangeText={setFront} placeholder="Escribe la pregunta aquí..." images={frontImages} onAddImage={() => pickImage('front')} onRemoveImage={(i) => removeImage('front', i)} />
            <View style={styles.audioRow}>
              <AudioButton target="front" />
              {isRecording && recordingFor === 'front' && <Text style={styles.recText}>Grabando...</Text>}
            </View>

            {cardType === 'cloze' ? (
              <>
                <Text style={styles.sectionLabel}>Texto con hueco</Text>
                <FieldEditor value={clozeText} onChangeText={setClozeText} placeholder={'El corazón {{c1::bombea}} sangre al cuerpo.'} images={[]} onAddImage={() => {}} onRemoveImage={() => {}} />
                <Text style={styles.sectionLabel}>Respuesta</Text>
                <FieldEditor value={back} onChangeText={setBack} placeholder="bombea" minHeight={64} images={[]} onAddImage={() => {}} onRemoveImage={() => {}} />
              </>
            ) : (
              <>
                <Text style={styles.sectionLabel}>Reverso</Text>
                <FieldEditor value={back} onChangeText={setBack} placeholder="Escribe la respuesta aquí..." images={backImages} onAddImage={() => pickImage('back')} onRemoveImage={(i) => removeImage('back', i)} />
                <View style={styles.audioRow}>
                  <AudioButton target="back" />
                  {isRecording && recordingFor === 'back' && <Text style={styles.recText}>Grabando...</Text>}
                </View>
              </>
            )}
          </>
        )}

        <Text style={styles.sectionLabel}>Mazo</Text>
        <TouchableOpacity onPress={() => setShowDeckPicker(p => !p)} activeOpacity={0.8} style={styles.deckSelector}>
          <Text style={styles.deckName} numberOfLines={1}>
            {selectedDeck ? `${selectedDeck.icon || '🧠'}  ${selectedDeck.name}` : 'Seleccionar mazo'}
          </Text>
          <ChevronDown size={18} color={L.textSub} strokeWidth={2} />
        </TouchableOpacity>
        {showDeckPicker && (
          <View style={styles.deckList}>
            {decks.map((d, i) => (
              <View key={d.id}>
                <TouchableOpacity onPress={() => { setSelectedDeckId(d.id); setShowDeckPicker(false); }} style={styles.deckListItem} activeOpacity={0.7}>
                  <Text style={styles.deckListEmoji}>{d.icon || '🧠'}</Text>
                  <Text style={[styles.deckListName, d.id === selectedDeckId && { color: L.primary, fontFamily: 'Nunito-Bold' }]}>{d.name}</Text>
                  {d.id === selectedDeckId && <Check size={16} color={L.primary} strokeWidth={2.5} />}
                </TouchableOpacity>
                {i < decks.length - 1 && <View style={styles.deckDivider} />}
              </View>
            ))}
          </View>
        )}

        <Text style={styles.sectionLabel}>Etiquetas</Text>
        <View style={styles.tagsRow}>
          {tags.map(tag => (
            <TouchableOpacity key={tag} onPress={() => removeTag(tag)} activeOpacity={0.7} style={styles.tagChip}>
              <Text style={styles.tagText}>{tag}</Text>
            </TouchableOpacity>
          ))}
          <TextInput style={styles.tagInput} placeholder={tags.length === 0 ? 'Agregar etiqueta...' : ''} placeholderTextColor={L.textMuted} value={tagInput} onChangeText={setTagInput} onSubmitEditing={addTag} returnKeyType="done" blurOnSubmit={false} />
          {tagInput.length > 0 && (
            <TouchableOpacity onPress={addTag} style={styles.tagAddBtn} hitSlop={{ top: 6, bottom: 6, left: 6, right: 6 }}>
              <Plus size={14} color={L.primary} strokeWidth={2.5} />
            </TouchableOpacity>
          )}
        </View>

        <View style={{ height: 60 }} />
      </ScrollView>
    </KeyboardAvoidingView>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: L.bg },
  header: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingTop: 56, paddingHorizontal: Spacing.lg, paddingBottom: Spacing.md, backgroundColor: L.card, borderBottomWidth: 1, borderBottomColor: L.border },
  headerSideBtn: { width: 36, height: 36, justifyContent: 'center', alignItems: 'center' },
  headerTitle: { fontFamily: 'Nunito-Bold', fontSize: FontSize.md, fontWeight: '700', color: L.text },
  scroll: { flex: 1 },
  scrollContent: { padding: Spacing.lg },
  sectionLabel: { fontFamily: 'Nunito-Bold', fontSize: FontSize.sm, fontWeight: '700', color: L.textSub, marginBottom: 8, marginTop: 18 },
  typeRow: { flexDirection: 'row', gap: 8 },
  typeBox: { flex: 1, alignItems: 'center', paddingVertical: 12, borderRadius: 14, borderWidth: 1.5, borderColor: L.border, backgroundColor: L.card, gap: 6 },
  typeBoxActive: { backgroundColor: L.primary, borderColor: L.primary },
  typeIconWrap: { width: 42, height: 42, borderRadius: 10, backgroundColor: L.bg, justifyContent: 'center', alignItems: 'center' },
  typeIconWrapActive: { backgroundColor: 'rgba(255,255,255,0.18)' },
  typeLabel: { fontFamily: 'Nunito-Regular', fontSize: 12, color: L.textSub },
  typeLabelActive: { fontFamily: 'Nunito-Bold', fontWeight: '700', color: L.primaryText },
  audioRow: { flexDirection: 'row', alignItems: 'center', gap: Spacing.sm, marginTop: 8, paddingLeft: Spacing.sm },
  recText: { fontFamily: 'Nunito-Regular', fontSize: FontSize.sm, color: L.recording },
  occPickerBtn: { backgroundColor: L.card, borderRadius: 14, borderWidth: 1.5, borderColor: L.border, borderStyle: 'dashed', height: 200, justifyContent: 'center', alignItems: 'center', gap: 12 },
  occPickerText: { fontFamily: 'Nunito-Bold', fontSize: FontSize.base, fontWeight: '700', color: L.primary },
  changeImgBtn: { alignSelf: 'center', marginTop: Spacing.sm, paddingVertical: 8, paddingHorizontal: Spacing.md },
  changeImgText: { fontFamily: 'Nunito-Bold', fontSize: FontSize.sm, fontWeight: '700', color: L.primary },
  deckSelector: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', backgroundColor: L.card, borderRadius: 14, borderWidth: 1.5, borderColor: L.border, paddingHorizontal: Spacing.md, paddingVertical: 14 },
  deckName: { fontFamily: 'Nunito-Regular', fontSize: FontSize.base, color: L.text, flex: 1 },
  deckList: { backgroundColor: L.card, borderRadius: 14, borderWidth: 1.5, borderColor: L.border, marginTop: 4, overflow: 'hidden' },
  deckListItem: { flexDirection: 'row', alignItems: 'center', paddingHorizontal: Spacing.md, paddingVertical: 12, gap: Spacing.sm },
  deckListEmoji: { fontSize: 18 },
  deckListName: { flex: 1, fontFamily: 'Nunito-Regular', fontSize: FontSize.base, color: L.text },
  deckDivider: { height: 1, backgroundColor: L.divider, marginLeft: 50 },
  tagsRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 8, alignItems: 'center', backgroundColor: L.card, borderRadius: 14, borderWidth: 1.5, borderColor: L.border, padding: Spacing.md, minHeight: 52 },
  tagChip: { backgroundColor: L.tagBg, borderRadius: 20, paddingHorizontal: 12, paddingVertical: 6 },
  tagText: { fontFamily: 'Nunito-Regular', fontSize: FontSize.sm, color: L.tagText },
  tagAddBtn: { width: 28, height: 28, borderRadius: 14, borderWidth: 1.5, borderColor: L.primary, justifyContent: 'center', alignItems: 'center' },
  tagInput: { fontFamily: 'Nunito-Regular', fontSize: FontSize.base, color: L.text, minWidth: 100, height: 28 },
});
