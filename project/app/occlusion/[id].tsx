import { useState, useEffect, useCallback, useRef } from 'react';
import {
  View, Text, StyleSheet, ScrollView, TouchableOpacity,
  Modal, TextInput, Alert, Dimensions, Image as RNImage,
  LayoutChangeEvent, GestureResponderEvent, PanResponder, Platform,
} from 'react-native';
import { router, useLocalSearchParams } from 'expo-router';
import { supabase } from '@/lib/supabase';
import { useAuth } from '@/contexts/AuthContext';
import { Spacing, Radius, FontSize } from '@/constants/theme';
import * as ImagePicker from 'expo-image-picker';
import * as FileSystem from 'expo-file-system';
import Svg, { Rect, Text as SvgText, G, Circle } from 'react-native-svg';
import {
  ChevronLeft, Trash2, Save, Eye, Image as ImageIcon,
  RotateCcw, BookOpen, HelpCircle, X, Check,
  Tag,
  Move,
} from 'lucide-react-native';

const D = {
  bg: '#0D0F1F',
  card: '#191B30',
  cardBorder: 'rgba(255,255,255,0.07)',
  text: '#FFFFFF',
  textSoft: 'rgba(255,255,255,0.55)',
  textMuted: 'rgba(255,255,255,0.35)',
  purple: '#6C4FEE',
  green: '#58CC02',
  macaw: '#1CB0F6',
  fox: '#FF9600',
  cardinal: '#FF4B4B',
};

const { width } = Dimensions.get('window');

const GUIDE_STEPS = [
  { title: 'Sube una imagen', desc: 'Toca el área de imagen para elegir una foto de tu galería.' },
  { title: 'Agrega zonas', desc: 'Toca sobre la imagen en el lugar exacto donde quieres crear una zona naranja. Aparecerá un aviso de confirmación.' },
  { title: 'Mueve y redimensiona', desc: 'Toca una zona naranja existente para seleccionarla. Usa las flechas para moverla y los botones +/- para cambiar su tamaño.' },
  { title: 'Etiqueta cada zona', desc: 'Con una zona seleccionada, toca el icono de etiqueta para escribir la respuesta que se revelará al estudiar.' },
  { title: 'Estudia', desc: 'Cambia a "Estudiar". Las zonas aparecen cubiertas. Toca una zona para revelar la respuesta.' },
];

interface OcclusionZone {
  id: string;
  x: number;
  y: number;
  w: number;
  h: number;
  label: string;
}

const MIN_SIZE = 30;
const RESIZE_HANDLE_SIZE = 24;
const DRAG_THRESHOLD = 4;

export default function OcclusionScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const { user } = useAuth();
  const [zones, setZones] = useState<OcclusionZone[]>([]);
  const [imageUri, setImageUri] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [selectedZone, setSelectedZone] = useState<string | null>(null);
  const [labelModal, setLabelModal] = useState(false);
  const [labelText, setLabelText] = useState('');
  const [editingZoneId, setEditingZoneId] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [mode, setMode] = useState<'edit' | 'study'>('edit');
  const [revealedZones, setRevealedZones] = useState<Set<string>>(new Set());
  const [imageLayout, setImageLayout] = useState({ w: 0, h: 0 });
  const [artifactTitle, setArtifactTitle] = useState('Oclusión de Imagen');
  const [showGuide, setShowGuide] = useState(true);
  const [pendingTap, setPendingTap] = useState<{ x: number; y: number } | null>(null);
  const [zoneActionId, setZoneActionId] = useState<string | null>(null);
  const [moveMode, setMoveMode] = useState(false);
  const imageContainerRef = useRef<View>(null);
  const containerPos = useRef({ x: 0, y: 0, w: 0, h: 0 });
  const dragState = useRef<{
    type: 'move' | 'resize' | null;
    zoneId: string | null;
    startZone: OcclusionZone | null;
  }>({ type: null, zoneId: null, startZone: null });
  const tapStart = useRef<{ x: number; y: number; time: number } | null>(null);

  const load = useCallback(async () => {
    if (!id) return;
    try {
      const { data, error } = await supabase
        .from('notebook_artifacts')
        .select('title, metadata, notebook_id')
        .eq('id', id)
        .maybeSingle();
      if (error || !data) return;
      setArtifactTitle(data.title || 'Oclusión de Imagen');
      const meta = data.metadata || { zones: [], image_url: null };
      setZones(meta.zones || []);
      if (meta.image_url) setImageUri(meta.image_url);
    } finally {
      setLoading(false);
    }
  }, [id]);

  useEffect(() => { load(); }, [load]);

  const pickImage = async () => {
    const result = await ImagePicker.launchImageLibraryAsync({
      mediaTypes: ImagePicker.MediaTypeOptions.Images,
      quality: 0.8,
    });
    if (!result.canceled && result.assets[0]) {
      setImageUri(result.assets[0].uri);
    }
  };

  const onImageLayout = (e: LayoutChangeEvent) => {
    const { width: w, height: h } = e.nativeEvent.layout;
    containerPos.current = { ...containerPos.current, w, h };
    setImageLayout({ w, h });
  };

  const measureContainer = (cb: (pos: typeof containerPos.current) => void) => {
    const ref = imageContainerRef.current;
    if (!ref) { cb(containerPos.current); return; }
    ref.measureInWindow((x, y, w, h) => {
      containerPos.current = { x, y, w, h };
      cb({ x, y, w, h });
    });
  };

  const hitTestZone = (localX: number, localY: number): OcclusionZone | null => {
    return [...zones].reverse().find(z =>
      localX >= z.x && localX <= z.x + z.w &&
      localY >= z.y && localY <= z.y + z.h
    ) || null;
  };

  const hitTestResize = (localX: number, localY: number): OcclusionZone | null => {
    return zones.find(z => {
      const cx = z.x + z.w;
      const cy = z.y + z.h;
      return localX >= cx - RESIZE_HANDLE_SIZE && localX <= cx + 6 &&
             localY >= cy - RESIZE_HANDLE_SIZE && localY <= cy + 6;
    }) || null;
  };

  const handleTap = (localX: number, localY: number) => {
    const hit = hitTestZone(localX, localY);
    if (hit) {
      setSelectedZone(hit.id);
      setZoneActionId(hit.id);
      setMoveMode(false);
      return;
    }
    if (selectedZone) {
      setSelectedZone(null);
      setZoneActionId(null);
      setMoveMode(false);
      return;
    }
    setPendingTap({ x: localX, y: localY });
  };

  const imagePanResponder = PanResponder.create({
    onStartShouldSetPanResponder: () => true,
    onMoveShouldSetPanResponder: (_, gesture) => {
      if (!moveMode) return false;
      return Math.abs(gesture.dx) > DRAG_THRESHOLD || Math.abs(gesture.dy) > DRAG_THRESHOLD;
    },
    onPanResponderGrant: (e) => {
      const localX = e.nativeEvent.locationX;
      const localY = e.nativeEvent.locationY;
      tapStart.current = { x: localX, y: localY, time: Date.now() };

      if (!moveMode) return;
      const resizeHit = hitTestResize(localX, localY);
      if (resizeHit && resizeHit.id === selectedZone) {
        dragState.current = { type: 'resize', zoneId: resizeHit.id, startZone: { ...resizeHit } };
        return;
      }
      const moveHit = hitTestZone(localX, localY);
      if (moveHit && moveHit.id === selectedZone) {
        dragState.current = { type: 'move', zoneId: moveHit.id, startZone: { ...moveHit } };
      }
    },
    onPanResponderMove: (_, gesture) => {
      const ds = dragState.current;
      if (!ds.type || !ds.startZone) return;
      const pos = containerPos.current;
      if (ds.type === 'move') {
        const start = ds.startZone;
        const maxX = pos.w - start.w;
        const maxY = pos.h - start.h;
        setZones(current => current.map(item =>
          item.id === start.id
            ? { ...item, x: Math.max(0, Math.min(start.x + gesture.dx, maxX)), y: Math.max(0, Math.min(start.y + gesture.dy, maxY)) }
            : item
        ));
      } else {
        const start = ds.startZone;
        setZones(current => current.map(item =>
          item.id === start.id
            ? { ...item, w: Math.max(MIN_SIZE, Math.min(start.w + gesture.dx, pos.w - start.x)), h: Math.max(MIN_SIZE, Math.min(start.h + gesture.dy, pos.h - start.y)) }
            : item
        ));
      }
    },
    onPanResponderRelease: (e) => {
      const ds = dragState.current;
      const wasDragging = ds.type !== null;
      dragState.current = { type: null, zoneId: null, startZone: null };
      if (wasDragging) return;
      const ts = tapStart.current;
      if (!ts) return;
      tapStart.current = null;
      const localX = e.nativeEvent.locationX;
      const localY = e.nativeEvent.locationY;
      if (Math.abs(localX - ts.x) < 10 && Math.abs(localY - ts.y) < 10) {
        handleTap(localX, localY);
      }
    },
    onPanResponderTerminate: () => {
      dragState.current = { type: null, zoneId: null, startZone: null };
      tapStart.current = null;
    },
  });

  const confirmCreateZone = () => {
    if (!pendingTap) return;
    const pos = containerPos.current;
    const zoneW = 80;
    const zoneH = 36;
    const newId = `zone_${Date.now()}`;
    const newZone: OcclusionZone = {
      id: newId,
      x: Math.max(0, Math.min(pendingTap.x - zoneW / 2, pos.w - zoneW)),
      y: Math.max(0, Math.min(pendingTap.y - zoneH / 2, pos.h - zoneH)),
      w: zoneW,
      h: zoneH,
      label: '',
    };
    setZones(prev => [...prev, newZone]);
    setSelectedZone(newId);
    setZoneActionId(null);
    setMoveMode(false);
    setEditingZoneId(newId);
    setPendingTap(null);
    setLabelText('');
    setLabelModal(true);
  };

  const cancelCreate = () => setPendingTap(null);

  const startMovingZone = () => {
    setMoveMode(true);
    setZoneActionId(null);
  };

  const deleteZone = (zoneId: string) => {
    Alert.alert('Eliminar zona', '¿Seguro que quieres eliminar esta zona?', [
      { text: 'Cancelar', style: 'cancel' },
      { text: 'Eliminar', style: 'destructive', onPress: () => { setZones(z => z.filter(z => z.id !== zoneId)); setSelectedZone(null); setZoneActionId(null); setMoveMode(false); } },
    ]);
  };

  const saveLabel = () => {
    if (!editingZoneId) return;
    const zid = editingZoneId;
    setZones(z => z.map(zone => zone.id === zid ? { ...zone, label: labelText.trim() || `Zona ${z.findIndex(z => z.id === zid) + 1}` } : zone));
    setLabelModal(false);
    setLabelText('');
    setEditingZoneId(null);
  };

  const openLabelForZone = (zoneId: string) => {
    const zone = zones.find(z => z.id === zoneId);
    if (!zone) return;
    setEditingZoneId(zoneId);
    setLabelText(zone.label);
    setLabelModal(true);
  };

  const uploadImage = async (): Promise<string | null> => {
    if (!imageUri) return null;
    if (imageUri.startsWith('http')) return imageUri;
    try {
      const blob = await new Promise<Blob>((resolve, reject) => {
        const xhr = new XMLHttpRequest();
        xhr.onload = () => resolve(xhr.response);
        xhr.onerror = (e) => reject(e);
        xhr.responseType = 'blob';
        xhr.open('GET', imageUri, true);
        xhr.send(null);
      });
      const ext = imageUri.split('.').pop()?.toLowerCase().split('?')[0] || 'png';
      const mime = ext === 'jpg' || ext === 'jpeg' ? 'image/jpeg' : 'image/png';
      const fileName = `occlusion/${id || Date.now()}_${Math.random().toString(36).slice(2)}.${ext}`;
      const { error: upErr } = await supabase.storage
        .from('card-images')
        .upload(fileName, blob, { contentType: mime, upsert: true });
      if (upErr) throw upErr;
      const { data: pub } = supabase.storage.from('card-images').getPublicUrl(fileName);
      return pub.publicUrl;
    } catch {
      return null;
    }
  };

  const save = async () => {
    if (!id) return;
    setSaving(true);
    try {
      const uploadedUrl = await uploadImage();
      if (!uploadedUrl) {
        Alert.alert('Error', 'No se pudo subir la imagen. Intenta de nuevo.');
        setSaving(false);
        return;
      }
      setImageUri(uploadedUrl);
      const { error } = await supabase
        .from('notebook_artifacts')
        .update({ metadata: { zones, image_url: uploadedUrl } })
        .eq('id', id);
      if (error) throw error;
      Alert.alert('Guardado', 'Tu oclusión se ha guardado correctamente');
    } catch {
      Alert.alert('Error', 'No se pudo guardar');
    } finally {
      setSaving(false);
    }
  };

  const saveAsDeck = async () => {
    if (!user || !id || zones.length === 0 || !imageUri) {
      Alert.alert('Sin zonas', 'Agrega al menos una zona e imagen antes de crear el mazo');
      return;
    }
    setSaving(true);
    try {
      const { data: deck, error: deckErr } = await supabase
        .from('decks')
        .insert({ user_id: user.id, name: artifactTitle, icon: '👁️', color: D.fox })
        .select('id')
        .single();
      if (deckErr || !deck) throw deckErr;
      const imgW = imageLayout.w || width - Spacing.lg * 2;
      const imgH = imageLayout.h || 320;
      const cards = zones.map(z => ({
        deck_id: deck.id,
        front: `¿Qué hay detrás de la zona marcada?`,
        back: z.label || 'Sin etiqueta',
        type: 'image',
        occlusion_image: imageUri,
        occlusion_masks: [{
          x: (z.x / imgW) * 100,
          y: (z.y / imgH) * 100,
          w: (z.w / imgW) * 100,
          h: (z.h / imgH) * 100,
          label: z.label || 'Sin etiqueta',
        }],
      }));
      await supabase.from('cards').insert(cards);
      await supabase.from('decks').update({ card_count: cards.length }).eq('id', deck.id);
      await supabase.from('notebook_artifacts').update({ deck_id: deck.id }).eq('id', id);
      Alert.alert(
        'Mazo creado',
        `Se crearon ${cards.length} tarjetas en "${artifactTitle}". ¿Ir a la biblioteca?`,
        [
          { text: 'Quedarme', style: 'cancel' },
          { text: 'Ir a Biblioteca', onPress: () => router.push('/(tabs)/library') },
        ]
      );
    } catch {
      Alert.alert('Error', 'No se pudo crear el mazo');
    } finally {
      setSaving(false);
    }
  };

  const revealZone = (zoneId: string) => {
    setRevealedZones(new Set([...revealedZones, zoneId]));
  };

  const resetStudy = () => setRevealedZones(new Set());

  const selectedZoneData = zones.find(z => z.id === selectedZone);
  const zoneActionData = zones.find(z => z.id === zoneActionId);

  if (loading) return <View style={s.root} />;

  return (
    <View style={s.root}>
      <View style={s.header}>
        <TouchableOpacity onPress={() => router.back()} hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}>
          <ChevronLeft size={24} color={D.text} strokeWidth={2.5} />
        </TouchableOpacity>
        <Text style={s.headerTitle} numberOfLines={1}>{artifactTitle}</Text>
        <TouchableOpacity onPress={() => setShowGuide(true)} hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}>
          <HelpCircle size={22} color={D.textMuted} strokeWidth={2} />
        </TouchableOpacity>
      </View>

      {/* Mode tabs */}
      <View style={s.modeTabs}>
        <TouchableOpacity onPress={() => setMode('edit')} style={[s.modeTab, mode === 'edit' && s.modeTabActive]}>
          <Text style={[s.modeTabText, mode === 'edit' && s.modeTabTextActive]}>Editar</Text>
        </TouchableOpacity>
        <TouchableOpacity onPress={() => { setMode('study'); resetStudy(); setSelectedZone(null); }} style={[s.modeTab, mode === 'study' && s.modeTabActive]}>
          <Text style={[s.modeTabText, mode === 'study' && s.modeTabTextActive]}>Estudiar</Text>
        </TouchableOpacity>
      </View>

      <ScrollView
        style={s.scroll}
        contentContainerStyle={s.scrollContent}
        showsVerticalScrollIndicator={false}
        scrollEnabled={!selectedZone && !moveMode}
      >
        {imageUri ? (
          <View
            ref={imageContainerRef}
            style={s.imageContainer}
            onLayout={onImageLayout}
          >
            <RNImage source={{ uri: imageUri }} style={s.image} resizeMode="contain" />
            <View
              style={StyleSheet.absoluteFill}
              {...(mode === 'edit' ? imagePanResponder.panHandlers : {})}
            >
              <Svg
                width={imageLayout.w || width - Spacing.lg * 2}
                height={imageLayout.h || 300}
                style={StyleSheet.absoluteFill}
              >
                {zones.map((zone) => {
                  const isRevealed = mode === 'study' && revealedZones.has(zone.id);
                  const isSelected = mode === 'edit' && selectedZone === zone.id;

                  if (mode === 'study') {
                    return isRevealed ? (
                      <G key={zone.id} onPress={() => {}}>
                        <Rect x={zone.x} y={zone.y} width={zone.w} height={zone.h}
                          fill="none" rx={6} stroke={D.fox} strokeWidth={2.5} />
                        <Rect x={zone.x} y={zone.y + zone.h - 22} width={zone.w} height={22}
                          fill={D.fox} rx={4} opacity={0.95} />
                        <SvgText x={zone.x + zone.w / 2} y={zone.y + zone.h - 6}
                          fill="#FFF" fontSize={10} fontWeight="800" textAnchor="middle">
                          {zone.label || 'Sin etiqueta'}
                        </SvgText>
                      </G>
                    ) : (
                      <G key={zone.id} onPress={() => revealZone(zone.id)}>
                        <Rect x={zone.x} y={zone.y} width={zone.w} height={zone.h}
                          fill={D.fox} rx={6} opacity={0.92}
                          stroke="rgba(255,255,255,0.4)" strokeWidth={1.5} />
                        <SvgText x={zone.x + zone.w / 2} y={zone.y + zone.h / 2 + 5}
                          fill="#FFF" fontSize={14} fontWeight="800" textAnchor="middle">
                          ?
                        </SvgText>
                      </G>
                    );
                  }

                  // Edit mode
                  return (
                    <G key={zone.id}>
                      <Rect
                        x={zone.x} y={zone.y} width={zone.w} height={zone.h}
                        fill={isSelected ? 'rgba(255,150,0,0.35)' : 'rgba(255,150,0,0.18)'}
                        rx={6}
                        stroke={isSelected ? '#FFFFFF' : D.fox}
                        strokeWidth={isSelected ? 2.5 : 1.5}
                        strokeDasharray={isSelected ? undefined : '4 2'}
                      />
                      {isSelected && moveMode && (
                        <>
                          <Rect
                            x={zone.x + zone.w - RESIZE_HANDLE_SIZE}
                            y={zone.y + zone.h - RESIZE_HANDLE_SIZE}
                            width={RESIZE_HANDLE_SIZE} height={RESIZE_HANDLE_SIZE}
                            rx={6}
                            fill={D.fox} stroke="#FFF" strokeWidth={2}
                          />
                          <SvgText
                            x={zone.x + zone.w - RESIZE_HANDLE_SIZE / 2}
                            y={zone.y + zone.h - RESIZE_HANDLE_SIZE / 2 + 4}
                            fill="#FFF" fontSize={13} fontWeight="900" textAnchor="middle"
                          >
                            ⤢
                          </SvgText>
                        </>
                      )}
                      <SvgText
                        x={zone.x + zone.w / 2} y={zone.y + zone.h / 2 + 4}
                        fill={isSelected ? '#FFF' : D.fox}
                        fontSize={10} fontWeight="700" textAnchor="middle"
                      >
                        {zone.label || 'Sin etiqueta'}
                      </SvgText>
                    </G>
                  );
                })}
              </Svg>
            </View>
          </View>
        ) : (
          <TouchableOpacity onPress={pickImage} activeOpacity={0.85} style={s.imagePicker}>
            <View style={s.pickerIcon}>
              <ImageIcon size={36} color={D.textMuted} strokeWidth={1.5} />
            </View>
            <Text style={s.pickerTitle}>Seleccionar imagen</Text>
            <Text style={s.pickerSub}>Elige una imagen para crear zonas de oclusión</Text>
          </TouchableOpacity>
        )}

        {mode === 'edit' && imageUri && !moveMode && (
          <View style={s.editHintRow}>
            <Text style={s.editHint}>
              {zones.length > 0
                ? `${zones.length} zona(s). Toca una zona naranja para ver opciones.`
                : 'Toca sobre la imagen para crear tu primera zona de oclusión.'}
            </Text>
          </View>
        )}
        {mode === 'edit' && imageUri && moveMode && selectedZoneData && (
          <View style={s.moveBanner}>
            <Text style={s.moveBannerText}>Arrastra la zona para moverla · esquina ⤢ para cambiar tamaño</Text>
            <TouchableOpacity onPress={() => setMoveMode(false)} style={s.moveBannerDone}>
              <Check size={16} color="#FFF" strokeWidth={2.5} />
              <Text style={s.moveBannerDoneText}>Listo</Text>
            </TouchableOpacity>
          </View>
        )}

        {mode === 'edit' && imageUri && !selectedZoneData && (
          <View style={s.editBottomRow}>
            <TouchableOpacity onPress={pickImage} style={s.editBtn}>
              <RotateCcw size={16} color={D.macaw} strokeWidth={2} />
              <Text style={s.editBtnText}>Cambiar imagen</Text>
            </TouchableOpacity>
          </View>
        )}

        {mode === 'study' && (
          <View style={s.studyInfo}>
            <Text style={s.studyText}>
              Toca cada zona naranja para revelar la respuesta. {revealedZones.size}/{zones.length} reveladas.
            </Text>
            {revealedZones.size === zones.length && zones.length > 0 && (
              <TouchableOpacity onPress={resetStudy} style={s.resetBtn}>
                <RotateCcw size={16} color="#FFF" strokeWidth={2} />
                <Text style={s.resetBtnText}>Reiniciar</Text>
              </TouchableOpacity>
            )}
          </View>
        )}

        <View style={{ height: 130 }} />
      </ScrollView>

      {/* Bottom action bar */}
      {mode === 'edit' && imageUri && (
        <View style={s.bottomBar}>
          <TouchableOpacity onPress={save} disabled={saving} style={s.bottomBtn}>
            <Save size={18} color="#FFF" strokeWidth={2} />
            <Text style={s.bottomBtnText}>Guardar</Text>
          </TouchableOpacity>
          <TouchableOpacity onPress={saveAsDeck} disabled={saving || zones.length === 0} style={[s.bottomBtn, s.bottomBtnPrimary, zones.length === 0 && { opacity: 0.4 }]}>
            <BookOpen size={18} color="#FFF" strokeWidth={2} />
            <Text style={s.bottomBtnText}>Crear mazo ({zones.length})</Text>
          </TouchableOpacity>
        </View>
      )}

      {/* Confirm create zone */}
      <Modal visible={!!pendingTap} animationType="fade" transparent onRequestClose={cancelCreate}>
        <View style={s.confirmOverlay}>
          <View style={s.confirmSheet}>
            <View style={[s.confirmIconWrap, { backgroundColor: D.fox + '20' }]}>
              <Eye size={28} color={D.fox} strokeWidth={2} />
            </View>
            <Text style={s.confirmTitle}>¿Crear zona aquí?</Text>
            <Text style={s.confirmSub}>
              Se creará una zona naranja de oclusión en el lugar donde tocaste.
              Después podrás moverla, redimensionarla y etiquetarla.
            </Text>
            <View style={s.confirmBtns}>
              <TouchableOpacity onPress={cancelCreate} style={s.confirmBtnCancel}>
                <Text style={s.confirmBtnCancelText}>Cancelar</Text>
              </TouchableOpacity>
              <TouchableOpacity onPress={confirmCreateZone} style={s.confirmBtnCreate}>
                <Check size={16} color="#FFF" strokeWidth={2.5} />
                <Text style={s.confirmBtnCreateText}>Crear zona</Text>
              </TouchableOpacity>
            </View>
          </View>
        </View>
      </Modal>

      {/* Zone action banner */}
      <Modal visible={!!zoneActionId} animationType="slide" transparent onRequestClose={() => setZoneActionId(null)}>
        <View style={s.modalOverlay}>
          <View style={s.actionSheet}>
            <View style={s.modalHandle} />
            <Text style={s.actionSheetTitle}>Opciones de la zona</Text>
            <Text style={s.actionSheetSub}>{zoneActionData?.label || 'Sin etiqueta'}</Text>
            <TouchableOpacity onPress={() => { const zid = zoneActionId!; setZoneActionId(null); openLabelForZone(zid); }} activeOpacity={0.85} style={s.actionSheetBtn}>
              <Tag size={20} color={D.fox} strokeWidth={2.5} />
              <Text style={s.actionSheetBtnText}>Editar etiqueta</Text>
            </TouchableOpacity>
            <TouchableOpacity onPress={() => { setZoneActionId(null); startMovingZone(); }} activeOpacity={0.85} style={s.actionSheetBtn}>
              <Move size={20} color={D.macaw} strokeWidth={2.5} />
              <Text style={[s.actionSheetBtnText, { color: D.macaw }]}>Mover zona</Text>
            </TouchableOpacity>
            <TouchableOpacity onPress={() => { const zid = zoneActionId!; setZoneActionId(null); deleteZone(zid); }} activeOpacity={0.85} style={[s.actionSheetBtn, { backgroundColor: 'rgba(255,75,75,0.08)' }]}>
              <Trash2 size={20} color={D.cardinal} strokeWidth={2.5} />
              <Text style={[s.actionSheetBtnText, { color: D.cardinal }]}>Eliminar zona</Text>
            </TouchableOpacity>
            <TouchableOpacity onPress={() => setZoneActionId(null)} activeOpacity={0.85} style={s.actionSheetCancel}>
              <Text style={s.actionSheetCancelText}>Cancelar</Text>
            </TouchableOpacity>
          </View>
        </View>
      </Modal>

      {/* Label modal */}
      <Modal visible={labelModal} animationType="slide" transparent onRequestClose={() => setLabelModal(false)}>
        <View style={s.modalOverlay}>
          <View style={s.modalSheet}>
            <View style={s.modalHandle} />
            <View style={s.modalHeader}>
              <Text style={s.modalTitle}>Etiqueta de la zona</Text>
              <TouchableOpacity onPress={() => setLabelModal(false)} hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}>
                <X size={22} color={D.textSoft} strokeWidth={2} />
              </TouchableOpacity>
            </View>
            <Text style={s.inputLabel}>¿Qué hay detrás de esta zona?</Text>
            <TextInput
              style={s.textInput}
              placeholder="Ej. Mitochondria, Neutral Bar..."
              placeholderTextColor={D.textMuted}
              value={labelText}
              onChangeText={setLabelText}
              autoFocus
              returnKeyType="done"
              onSubmitEditing={saveLabel}
            />
            <TouchableOpacity onPress={saveLabel} activeOpacity={0.85} style={s.saveBtn}>
              <Text style={s.saveBtnText}>GUARDAR ETIQUETA</Text>
            </TouchableOpacity>
          </View>
        </View>
      </Modal>

      {/* Guide modal */}
      <Modal visible={showGuide} animationType="fade" transparent onRequestClose={() => setShowGuide(false)}>
        <View style={s.guideOverlay}>
          <View style={s.guideSheet}>
            <View style={s.guideHeader}>
              <HelpCircle size={26} color={D.fox} strokeWidth={2} />
              <Text style={s.guideTitle}>Guía de Oclusión</Text>
              <TouchableOpacity onPress={() => setShowGuide(false)} hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}>
                <X size={22} color={D.textSoft} strokeWidth={2} />
              </TouchableOpacity>
            </View>
            <ScrollView style={s.guideScroll} showsVerticalScrollIndicator={false}>
              {GUIDE_STEPS.map((step, idx) => (
                <View key={idx} style={[s.guideStep, idx === GUIDE_STEPS.length - 1 && { marginBottom: 0 }]}>
                  <View style={s.guideStepNum}>
                    <Text style={s.guideStepNumText}>{idx + 1}</Text>
                  </View>
                  <View style={{ flex: 1 }}>
                    <Text style={s.guideStepTitle}>{step.title}</Text>
                    <Text style={s.guideStepDesc}>{step.desc}</Text>
                  </View>
                </View>
              ))}
            </ScrollView>
            <TouchableOpacity onPress={() => setShowGuide(false)} activeOpacity={0.85} style={s.guideStartBtn}>
              <Text style={s.guideStartBtnText}>ENTENDIDO, EMPEZAR</Text>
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
  modeTabs: { flexDirection: 'row', gap: Spacing.sm, paddingHorizontal: Spacing.lg, marginBottom: Spacing.md },
  modeTab: { flex: 1, alignItems: 'center', paddingVertical: 10, borderRadius: 12, backgroundColor: 'rgba(255,255,255,0.05)' },
  modeTabActive: { backgroundColor: D.purple },
  modeTabText: { fontFamily: 'Nunito-Bold', fontSize: FontSize.base, fontWeight: '700', color: D.textSoft },
  modeTabTextActive: { color: '#FFFFFF' },
  scroll: { flex: 1 },
  scrollContent: { paddingHorizontal: Spacing.lg, paddingTop: 4 },
  imageContainer: {
    borderRadius: Radius.xl, overflow: 'hidden', backgroundColor: D.card,
    borderWidth: 1.5, borderColor: D.cardBorder, marginBottom: Spacing.md,
  },
  image: { width: '100%', height: 300, resizeMode: 'contain' },
  imagePicker: {
    backgroundColor: D.card, borderRadius: Radius.xl, borderWidth: 2,
    borderColor: 'rgba(255,255,255,0.1)', borderStyle: 'dashed',
    padding: Spacing.xxl, alignItems: 'center', gap: Spacing.sm, marginBottom: Spacing.lg,
  },
  pickerIcon: { width: 72, height: 72, borderRadius: 36, backgroundColor: 'rgba(255,255,255,0.04)', justifyContent: 'center', alignItems: 'center' },
  pickerTitle: { fontFamily: 'Nunito-Bold', fontSize: FontSize.md, fontWeight: '700', color: D.textSoft },
  pickerSub: { fontFamily: 'Nunito-Regular', fontSize: FontSize.sm, color: D.textMuted, textAlign: 'center' },
  editHintRow: { marginBottom: Spacing.sm },
  editHint: { fontFamily: 'Nunito-Regular', fontSize: FontSize.sm, color: D.textMuted, textAlign: 'center', lineHeight: 18 },
  // Zone controls panel
  moveBanner: {
    flexDirection: 'row', alignItems: 'center', gap: Spacing.sm,
    backgroundColor: D.card, borderRadius: 14, borderWidth: 1.5,
    borderColor: D.fox, paddingHorizontal: Spacing.md, paddingVertical: 10,
    marginBottom: Spacing.md,
  },
  moveBannerText: { flex: 1, fontFamily: 'Nunito-Regular', fontSize: FontSize.sm, color: D.text, lineHeight: 18 },
  moveBannerDone: { flexDirection: 'row', alignItems: 'center', gap: 4, backgroundColor: D.fox, borderRadius: 10, paddingHorizontal: 12, paddingVertical: 8 },
  moveBannerDoneText: { fontFamily: 'Nunito-Bold', fontSize: FontSize.sm, fontWeight: '700', color: '#FFF' },
  actionSheet: { backgroundColor: D.card, borderTopLeftRadius: 24, borderTopRightRadius: 24, padding: Spacing.lg, paddingBottom: 40 },
  actionSheetTitle: { fontFamily: 'Nunito-ExtraBold', fontSize: FontSize.lg, fontWeight: '800', color: D.text, textAlign: 'center' },
  actionSheetSub: { fontFamily: 'Nunito-Bold', fontSize: FontSize.base, fontWeight: '700', color: D.fox, textAlign: 'center', marginBottom: Spacing.lg },
  actionSheetBtn: { flexDirection: 'row', alignItems: 'center', gap: 14, backgroundColor: 'rgba(255,255,255,0.05)', borderRadius: 14, paddingVertical: 16, paddingHorizontal: Spacing.md, marginBottom: 10 },
  actionSheetBtnText: { fontFamily: 'Nunito-Bold', fontSize: FontSize.md, fontWeight: '700', color: D.text },
  actionSheetCancel: { alignItems: 'center', paddingVertical: 14, marginTop: 6 },
  actionSheetCancelText: { fontFamily: 'Nunito-Bold', fontSize: FontSize.base, fontWeight: '700', color: D.textMuted },
  editBottomRow: { marginBottom: Spacing.md },
  editBtn: { flexDirection: 'row', alignItems: 'center', gap: 6, backgroundColor: D.card, borderRadius: 12, paddingHorizontal: Spacing.md, paddingVertical: 10, borderWidth: 1.5, borderColor: D.cardBorder, alignSelf: 'flex-start' },
  editBtnText: { fontFamily: 'Nunito-Bold', fontSize: FontSize.sm, fontWeight: '700', color: D.macaw },
  studyInfo: { alignItems: 'center', gap: Spacing.md, marginBottom: Spacing.md },
  studyText: { fontFamily: 'Nunito-Regular', fontSize: FontSize.sm, color: D.textSoft, textAlign: 'center', lineHeight: 20 },
  resetBtn: { flexDirection: 'row', alignItems: 'center', gap: 6, backgroundColor: D.purple, borderRadius: 12, paddingHorizontal: Spacing.lg, paddingVertical: 10 },
  resetBtnText: { fontFamily: 'Nunito-Bold', fontSize: FontSize.sm, fontWeight: '700', color: '#FFF' },
  bottomBar: {
    position: 'absolute', bottom: 0, left: 0, right: 0,
    flexDirection: 'row', gap: Spacing.sm,
    paddingHorizontal: Spacing.lg, paddingBottom: 40, paddingTop: Spacing.md,
    backgroundColor: D.bg, borderTopColor: D.cardBorder, borderTopWidth: 1,
  },
  bottomBtn: {
    flex: 1, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8,
    backgroundColor: D.card, borderRadius: 14, paddingVertical: 14,
    borderWidth: 1.5, borderColor: D.cardBorder,
  },
  bottomBtnPrimary: { backgroundColor: D.purple, borderColor: D.purple },
  bottomBtnText: { fontFamily: 'Nunito-Bold', fontSize: FontSize.base, fontWeight: '700', color: '#FFF' },
  // Confirm modal
  confirmOverlay: { flex: 1, justifyContent: 'center', alignItems: 'center', backgroundColor: 'rgba(0,0,0,0.65)', padding: Spacing.lg },
  confirmSheet: { backgroundColor: D.card, borderRadius: 22, padding: Spacing.xl, width: '100%', maxWidth: 340, alignItems: 'center', gap: Spacing.md },
  confirmIconWrap: { width: 60, height: 60, borderRadius: 30, alignItems: 'center', justifyContent: 'center' },
  confirmTitle: { fontFamily: 'Nunito-ExtraBold', fontSize: FontSize.lg, fontWeight: '800', color: D.text, textAlign: 'center' },
  confirmSub: { fontFamily: 'Nunito-Regular', fontSize: FontSize.sm, color: D.textSoft, textAlign: 'center', lineHeight: 20 },
  confirmBtns: { flexDirection: 'row', gap: Spacing.sm, width: '100%', marginTop: 4 },
  confirmBtnCancel: {
    flex: 1, paddingVertical: 13, borderRadius: 13,
    backgroundColor: 'rgba(255,255,255,0.07)', alignItems: 'center',
  },
  confirmBtnCancelText: { fontFamily: 'Nunito-Bold', fontSize: FontSize.base, fontWeight: '700', color: D.textSoft },
  confirmBtnCreate: {
    flex: 1, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 6,
    paddingVertical: 13, borderRadius: 13, backgroundColor: D.fox,
  },
  confirmBtnCreateText: { fontFamily: 'Nunito-Bold', fontSize: FontSize.base, fontWeight: '700', color: '#FFF' },
  // Label modal
  modalOverlay: { flex: 1, justifyContent: 'flex-end', backgroundColor: 'rgba(0,0,0,0.6)' },
  modalSheet: { backgroundColor: D.card, borderTopLeftRadius: 24, borderTopRightRadius: 24, padding: Spacing.lg, paddingBottom: 40 },
  modalHandle: { width: 40, height: 4, borderRadius: 2, backgroundColor: 'rgba(255,255,255,0.15)', alignSelf: 'center', marginBottom: Spacing.lg },
  modalHeader: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: Spacing.md },
  modalTitle: { fontFamily: 'Nunito-ExtraBold', fontSize: FontSize.lg, fontWeight: '800', color: D.text },
  inputLabel: { fontFamily: 'Nunito-Bold', fontSize: FontSize.sm, fontWeight: '700', color: D.textSoft, marginBottom: 6, marginTop: Spacing.md },
  textInput: {
    borderWidth: 1.5, borderColor: 'rgba(255,255,255,0.1)', borderRadius: 12,
    paddingHorizontal: Spacing.md, paddingVertical: 12,
    fontFamily: 'Nunito-Regular', fontSize: FontSize.base, color: D.text,
    backgroundColor: 'rgba(255,255,255,0.04)',
  },
  saveBtn: { backgroundColor: D.purple, borderRadius: 14, height: 52, alignItems: 'center', justifyContent: 'center', marginTop: Spacing.lg },
  saveBtnText: { color: '#FFF', fontFamily: 'Nunito-Bold', fontSize: FontSize.base, fontWeight: '700', letterSpacing: 0.5 },
  // Guide modal
  guideOverlay: { flex: 1, justifyContent: 'center', alignItems: 'center', backgroundColor: 'rgba(0,0,0,0.75)', padding: Spacing.lg },
  guideSheet: { backgroundColor: D.card, borderRadius: 24, padding: Spacing.xl, width: '100%', maxWidth: 380, maxHeight: '85%' },
  guideHeader: { flexDirection: 'row', alignItems: 'center', gap: Spacing.sm, marginBottom: Spacing.lg },
  guideTitle: { flex: 1, fontFamily: 'Nunito-ExtraBold', fontSize: FontSize.lg, fontWeight: '800', color: D.text },
  guideScroll: { maxHeight: 300, marginBottom: Spacing.lg },
  guideStep: { flexDirection: 'row', gap: Spacing.md, marginBottom: Spacing.lg },
  guideStepNum: { width: 32, height: 32, borderRadius: 16, backgroundColor: D.fox, justifyContent: 'center', alignItems: 'center' },
  guideStepNumText: { fontFamily: 'Nunito-ExtraBold', fontSize: FontSize.base, fontWeight: '800', color: '#FFF' },
  guideStepTitle: { fontFamily: 'Nunito-Bold', fontSize: FontSize.base, fontWeight: '700', color: D.text, marginBottom: 4 },
  guideStepDesc: { fontFamily: 'Nunito-Regular', fontSize: FontSize.sm, color: D.textSoft, lineHeight: 20 },
  guideStartBtn: { backgroundColor: D.fox, borderRadius: 14, height: 52, alignItems: 'center', justifyContent: 'center' },
  guideStartBtnText: { color: '#FFF', fontFamily: 'Nunito-Bold', fontSize: FontSize.base, fontWeight: '700', letterSpacing: 0.5 },
});
