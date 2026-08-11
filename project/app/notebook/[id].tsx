import { useState, useEffect, useCallback } from 'react';
import {
  View, Text, StyleSheet, ScrollView, TouchableOpacity,
  Modal, TextInput, Alert, Dimensions, ActivityIndicator,
} from 'react-native';
import { router, useLocalSearchParams } from 'expo-router';
import { useAuth } from '@/contexts/AuthContext';
import { supabase } from '@/lib/supabase';
import { Spacing, Radius, FontSize } from '@/constants/theme';
import {
  ChevronLeft, Plus, X, FileText, Link2, Video, Type,
  Image as ImageIcon, Sparkles, Network, Eye, Layers,
  FileUp, Trash2, ChevronRight, BookOpen, CheckCircle, AlertCircle,
  Image as InfographicIcon,
} from 'lucide-react-native';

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
  cardinal: '#FF4B4B',
};

const { width } = Dimensions.get('window');

interface Source {
  id: string; type: string; title: string; content: string | null;
  url: string | null; status: string; created_at: string;
}
interface Artifact {
  id: string; type: string; title: string; deck_id: string | null;
  metadata: any; created_at: string;
}
interface NotebookData {
  id: string; title: string; description: string | null; icon: string; color: string;
}
interface GenResult {
  deckId: string | null;
  deckName: string;
  mindmapId: string | null;
  mindmapTitle: string;
  hasMindmap: boolean;
  hasFlashcards: boolean;
  hasInfographic: boolean;
  infographicId: string | null;
  flashcardError?: string;
  mindmapError?: string;
  infographicError?: string;
}

const SOURCE_ICONS: Record<string, any> = {
  pdf: FileText, docx: FileText, ppt: FileText,
  url: Link2, video: Video, text: Type, image: ImageIcon,
};

const STUDIO_TOOLS = [
  { type: 'flashcards', label: 'Flashcards', desc: 'Genera tarjetas de estudio', icon: Layers, color: D.green },
  { type: 'mindmap', label: 'Mapa Mental', desc: 'Organiza ideas visualmente', icon: Network, color: D.macaw },
  { type: 'image_occlusion', label: 'Oclusión', desc: 'Oculta zonas de una imagen', icon: Eye, color: D.fox },
  { type: 'infographic', label: 'Infografía', desc: 'Genera una infografía visual', icon: Sparkles, color: D.bee },
];

const EMOJIS = ['🧠','📚','🔬','⚗️','🧬','🫀','🫁','🏥','✈️','🌍','🗣️','💻','📊','📐','🔢','🎨','🎵','🏋️','⚽','🍎','🐍','☕','🦋','🌿','🔭','⚡','🏛️','📜','🎯','🌎'];

export default function NotebookDetailScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const { user } = useAuth();
  const [notebook, setNotebook] = useState<NotebookData | null>(null);
  const [sources, setSources] = useState<Source[]>([]);
  const [artifacts, setArtifacts] = useState<Artifact[]>([]);
  const [loading, setLoading] = useState(true);

  // Source modal
  const [sourceModal, setSourceModal] = useState(false);
  const [sourceType, setSourceType] = useState<'url' | 'text'>('text');
  const [sourceTitle, setSourceTitle] = useState('');
  const [sourceContent, setSourceContent] = useState('');
  const [sourceUrl, setSourceUrl] = useState('');

  // Pre-launch flashcards modal
  const [fcModal, setFcModal] = useState(false);
  const [fcName, setFcName] = useState('');
  const [fcIcon, setFcIcon] = useState('🧠');

  // AI generation state
  const [generating, setGenerating] = useState(false);
  const [genStatus, setGenStatus] = useState('');
  const [genError, setGenError] = useState<string | null>(null);

  // Success banner
  const [genResult, setGenResult] = useState<GenResult | null>(null);

  const load = useCallback(async () => {
    if (!id) return;
    try {
      const [nbRes, srcRes, artRes] = await Promise.all([
        supabase.from('notebooks').select('id, title, description, icon, color').eq('id', id).maybeSingle(),
        supabase.from('notebook_sources').select('*').eq('notebook_id', id).order('created_at', { ascending: false }),
        supabase.from('notebook_artifacts').select('*').eq('notebook_id', id).order('created_at', { ascending: false }),
      ]);
      if (nbRes.data) setNotebook(nbRes.data);
      if (srcRes.data) setSources(srcRes.data);
      if (artRes.data) setArtifacts(artRes.data);
    } finally {
      setLoading(false);
    }
  }, [id]);

  useEffect(() => { load(); }, [load]);

  const getToken = async () => {
    const { data: { session } } = await supabase.auth.getSession();
    return session?.access_token || '';
  };

  const callEdge = async (slug: string, body: object, token: string) => {
    const SUPABASE_URL = process.env.EXPO_PUBLIC_SUPABASE_URL;
    const resp = await fetch(`${SUPABASE_URL}/functions/v1/${slug}`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
      body: JSON.stringify(body),
    });
    const data = await resp.json();
    if (!resp.ok) throw new Error(data.error || 'Error de IA');
    return data;
  };

  const runAutoGeneration = async (opts: {
    sourceText?: string;
    sourceUrl?: string;
    deckName: string;
    notebookId: string;
    generateMindmap: boolean;
  }) => {
    const { deckName, notebookId, generateMindmap } = opts;
    const token = await getToken();
    const result: GenResult = {
      deckId: null, deckName,
      mindmapId: null, mindmapTitle: '',
      hasFlashcards: false, hasMindmap: false,
      hasInfographic: false, infographicId: null,
    };

    // 1. Generate flashcards
    try {
      setGenStatus('Analizando contenido...');
      const cardBody: any = { rootLabel: deckName };
      if (opts.sourceUrl) cardBody.url = opts.sourceUrl;
      if (opts.sourceText) cardBody.text = opts.sourceText;
      const cardData = await callEdge('generate-cards', cardBody, token);
      const generatedCards: any[] = cardData.cards || [];

      if (generatedCards.length > 0) {
        setGenStatus(`Guardando ${generatedCards.length} flashcards...`);
        const { data: deck } = await supabase
          .from('decks')
          .insert({ user_id: user!.id, name: deckName, icon: '🧠', card_count: 0 })
          .select('id')
          .single();
        if (deck) {
          await supabase.from('cards').insert(
            generatedCards.map((c: any) => ({
              deck_id: deck.id,
              front: c.front,
              back: c.back,
              type: c.type || 'basic',
            }))
          );
          await supabase.from('decks').update({ card_count: generatedCards.length }).eq('id', deck.id);
          await supabase.from('notebook_artifacts').insert({
            notebook_id: notebookId, deck_id: deck.id, type: 'flashcards', title: deckName,
          });
          result.deckId = deck.id;
          result.hasFlashcards = true;
        }
      }
    } catch (e: any) {
      result.flashcardError = e?.message || 'Error desconocido';
    }

    // 2. Generate mind map (both URL and text sources)
    if (generateMindmap) {
      try {
        setGenStatus('Creando mapa mental...');
        const mapBody: any = { rootLabel: deckName };
        if (opts.sourceUrl) mapBody.url = opts.sourceUrl;
        if (opts.sourceText) mapBody.text = opts.sourceText;
        const mapData = await callEdge('generate-mindmap', mapBody, token);

        if (mapData.mermaid) {
          const mapTitle = `Mapa: ${deckName}`;
          const { data: art } = await supabase
            .from('notebook_artifacts')
            .insert({
              notebook_id: notebookId,
              type: 'mindmap',
              title: mapTitle,
              metadata: { mermaid: mapData.mermaid },
            })
            .select('id')
            .single();
          if (art) {
            result.mindmapId = art.id;
            result.mindmapTitle = mapTitle;
            result.hasMindmap = true;
          }
        }
      } catch (e: any) {
        result.mindmapError = e?.message || 'Error desconocido';
      }
    }

    // 3. Generate infographic
    try {
      setGenStatus('Creando infografía...');
      const infoBody: any = { rootLabel: deckName, type: 'educational' };
      if (opts.sourceUrl) infoBody.url = opts.sourceUrl;
      if (opts.sourceText) infoBody.text = opts.sourceText;
      const infoData = await callEdge('generate-infographic', infoBody, token);

      if (infoData.infographic) {
        const infoTitle = `Infografía: ${deckName}`;
        const { data: art } = await supabase
          .from('notebook_artifacts')
          .insert({
            notebook_id: notebookId,
            type: 'infographic',
            title: infoTitle,
            metadata: { infographic: infoData.infographic, infographicType: 'educational' },
          })
          .select('id')
          .single();
        if (art) {
          result.infographicId = art.id;
          result.hasInfographic = true;
        }
      }
    } catch (e: any) {
      result.infographicError = e?.message || 'Error desconocido';
    }

    return result;
  };

  const addSource = async () => {
    if (!id) return;
    const trimmedUrl = sourceUrl.trim();
    const trimmedText = sourceContent.trim();
    const title = sourceTitle.trim() || (sourceType === 'url' ? 'Enlace' : 'Texto pegado');

    if (sourceType === 'url' && !trimmedUrl) {
      Alert.alert('Ingresa el enlace', 'Escribe una URL válida (ej. https://es.wikipedia.org/wiki/Fisica)');
      return;
    }
    if (sourceType === 'text' && !trimmedText) return;

    setGenError(null);

    try {
      const insertData: any = { notebook_id: id, type: sourceType, title, status: 'ready' };
      if (sourceType === 'url') {
        insertData.url = trimmedUrl;
        insertData.content = trimmedUrl;
      } else {
        insertData.content = trimmedText;
      }

      const { error } = await supabase.from('notebook_sources').insert(insertData);
      if (error) throw error;

      // Close modal and clear fields
      setSourceModal(false);
      setSourceTitle(''); setSourceContent(''); setSourceUrl('');
      load();

      // Auto-generate flashcards AND mind map for both URL and text sources
      setGenerating(true);
      setGenStatus('Iniciando generación con IA...');
      try {
        const result = await runAutoGeneration({
          sourceText: sourceType === 'text' ? trimmedText : undefined,
          sourceUrl: sourceType === 'url' ? trimmedUrl : undefined,
          deckName: title,
          notebookId: id,
          generateMindmap: true,
        });
        load();
        if (result.hasFlashcards || result.hasMindmap) {
          setGenResult(result);
        }
        // Collect errors to show the user
        const errs: string[] = [];
        if (result.flashcardError) errs.push(`Flashcards: ${result.flashcardError}`);
        if (result.mindmapError) errs.push(`Mapa mental: ${result.mindmapError}`);
        if (result.infographicError) errs.push(`Infografía: ${result.infographicError}`);
        const anySuccess = result.hasFlashcards || result.hasMindmap || result.hasInfographic;
        if (errs.length > 0 && !anySuccess) {
          setGenError('No se pudo generar el contenido: ' + errs.join('. '));
        } else if (errs.length > 0) {
          setGenError('Algunos errores: ' + errs.join('. '));
        }
      } catch (e: any) {
        setGenError(e?.message || 'Error desconocido en la generación');
      } finally {
        setGenerating(false);
        setGenStatus('');
      }
    } catch (_) {
      Alert.alert('Error', 'No se pudo agregar la fuente');
    }
  };

  const deleteSource = async (sourceId: string) => {
    await supabase.from('notebook_sources').delete().eq('id', sourceId);
    load();
  };

  const deleteArtifact = async (artifactId: string) => {
    Alert.alert(
      'Eliminar artefacto',
      '¿Seguro que quieres eliminar este artefacto?',
      [
        { text: 'Cancelar', style: 'cancel' },
        {
          text: 'Eliminar',
          style: 'destructive',
          onPress: async () => {
            await supabase.from('notebook_artifacts').delete().eq('id', artifactId);
            load();
          },
        },
      ]
    );
  };

  const [infoTypeModal, setInfoTypeModal] = useState(false);

  const generateInfographic = async (infoType: 'educational' | 'image') => {
    if (!id || !notebook) return;
    setInfoTypeModal(false);
    const sourcesText = sources
      .map(src => src.content || src.url || src.title)
      .filter(Boolean)
      .join('\n\n');
    if (!sourcesText) {
      Alert.alert('Sin contenido', 'Agrega una fuente de información primero para generar una infografía.');
      return;
    }
    setGenerating(true);
    setGenStatus(infoType === 'image' ? 'Generando imagen con IA...' : 'Generando infografía con IA...');
    setGenError(null);
    try {
      const token = await getToken();
      const infoBody: any = { rootLabel: notebook.title, type: infoType };
      const textSource = sources.find(s => s.type === 'text' && s.content);
      const urlSource = sources.find(s => s.type === 'url' && s.url);
      if (urlSource) infoBody.url = urlSource.url;
      else if (textSource) infoBody.text = textSource.content;
      const infoData = await callEdge('generate-infographic', infoBody, token);
      if (infoData.infographic) {
        const infoTitle = `Infografía: ${notebook.title}`;
        const { data: art } = await supabase
          .from('notebook_artifacts')
          .insert({
            notebook_id: id, type: 'infographic', title: infoTitle,
            metadata: {
              infographic: infoData.infographic,
              infographicType: infoType,
            },
          })
          .select('id')
          .single();
        if (art) {
          load();
          router.push(`/infographic/${art.id}`);
        }
      }
    } catch (e: any) {
      setGenError(e?.message || 'Error al generar la infografía');
    } finally {
      setGenerating(false);
      setGenStatus('');
    }
  };

  const launchTool = async (toolType: string) => {
    if (!id || !user) return;
    if (toolType === 'infographic') {
      setInfoTypeModal(true);
      return;
    }
    if (toolType === 'flashcards') {
      setFcName(notebook?.title || 'Nuevo mazo');
      setFcIcon(notebook?.icon || '🧠');
      setFcModal(true);
      return;
    }
    if (toolType === 'mindmap') {
      const { data: art, error } = await supabase
        .from('notebook_artifacts')
        .insert({ notebook_id: id, type: 'mindmap', title: 'Mapa Mental', metadata: { nodes: [], edges: [] } })
        .select('id')
        .single();
      if (error || !art) { Alert.alert('Error', 'No se pudo crear el mapa mental'); return; }
      router.push(`/mindmap/${art.id}`);
      return;
    }
    if (toolType === 'image_occlusion') {
      const { data: art, error } = await supabase
        .from('notebook_artifacts')
        .insert({ notebook_id: id, type: 'image_occlusion', title: 'Oclusión de Imagen', metadata: { zones: [] } })
        .select('id')
        .single();
      if (error || !art) { Alert.alert('Error', 'No se pudo crear la oclusión'); return; }
      router.push(`/occlusion/${art.id}`);
      return;
    }
  };

  const openArtifact = (artifact: Artifact) => {
    if (artifact.type === 'mindmap') router.push(`/mindmap/${artifact.id}`);
    else if (artifact.type === 'image_occlusion') router.push(`/occlusion/${artifact.id}`);
    else if (artifact.type === 'infographic') router.push(`/infographic/${artifact.id}`);
    else if (artifact.deck_id) router.push(`/deck/${artifact.deck_id}`);
  };

  return (
    <View style={styles.root}>
      <View style={styles.header}>
        <TouchableOpacity onPress={() => router.back()} hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}>
          <ChevronLeft size={24} color={D.text} strokeWidth={2.5} />
        </TouchableOpacity>
        <Text style={styles.headerTitle} numberOfLines={1}>{notebook?.title || 'Cuaderno'}</Text>
        <View style={{ width: 36 }} />
      </View>

      <ScrollView showsVerticalScrollIndicator={false} contentContainerStyle={styles.scroll}>
        {/* Notebook info */}
        <View style={styles.nbInfo}>
          <View style={[styles.nbIcon, { backgroundColor: (notebook?.color || D.purple) + '22' }]}>
            <Text style={styles.nbEmoji}>{notebook?.icon || '📓'}</Text>
          </View>
          <View style={styles.nbInfoText}>
            <Text style={styles.nbDesc}>{notebook?.description || 'Sin descripción'}</Text>
            <Text style={styles.nbMeta}>{sources.length} fuentes · {artifacts.length} artefactos</Text>
          </View>
        </View>

        {/* Success banner */}
        {genResult && (
          <View style={styles.successBanner}>
            <View style={styles.successHeader}>
              <CheckCircle size={20} color={D.green} strokeWidth={2} />
              <Text style={styles.successTitle}>Contenido generado con IA</Text>
              <TouchableOpacity onPress={() => setGenResult(null)} hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}>
                <X size={18} color={D.textMuted} strokeWidth={2} />
              </TouchableOpacity>
            </View>
            <Text style={styles.successSub}>
              {genResult.hasFlashcards && genResult.hasMindmap
                ? `Se crearon flashcards y un mapa mental para "${genResult.deckName}".`
                : genResult.hasFlashcards
                ? `Se crearon flashcards de estudio para "${genResult.deckName}".`
                : `Se creó un mapa mental para "${genResult.mindmapTitle}".`}
            </Text>
            <View style={styles.successActions}>
              {genResult.hasFlashcards && genResult.deckId && (
                <TouchableOpacity
                  onPress={() => { setGenResult(null); router.push(`/deck/${genResult.deckId}`); }}
                  style={[styles.successBtn, { backgroundColor: D.green + '22', borderColor: D.green + '44' }]}
                >
                  <Layers size={16} color={D.green} strokeWidth={2} />
                  <Text style={[styles.successBtnText, { color: D.green }]}>Ver flashcards</Text>
                </TouchableOpacity>
              )}
              {genResult.hasMindmap && genResult.mindmapId && (
                <TouchableOpacity
                  onPress={() => { setGenResult(null); router.push(`/mindmap/${genResult.mindmapId}`); }}
                  style={[styles.successBtn, { backgroundColor: D.macaw + '22', borderColor: D.macaw + '44' }]}
                >
                  <Network size={16} color={D.macaw} strokeWidth={2} />
                  <Text style={[styles.successBtnText, { color: D.macaw }]}>Ver mapa mental</Text>
                </TouchableOpacity>
              )}
            </View>
          </View>
        )}

        {/* Error banner */}
        {genError && !generating && (
          <View style={styles.errorBanner}>
            <View style={styles.errorHeader}>
              <AlertCircle size={20} color={D.cardinal} strokeWidth={2} />
              <Text style={styles.errorTitle}>Error en la generación</Text>
              <TouchableOpacity onPress={() => setGenError(null)} hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}>
                <X size={18} color={D.textMuted} strokeWidth={2} />
              </TouchableOpacity>
            </View>
            <Text style={styles.errorSub}>{genError}</Text>
          </View>
        )}

        {/* Sources */}
        <View style={styles.sectionHeader}>
          <Text style={styles.sectionTitle}>Fuentes</Text>
          <TouchableOpacity onPress={() => setSourceModal(true)} style={styles.addBtn}>
            <Plus size={16} color={D.purpleLight} strokeWidth={2.5} />
            <Text style={styles.addBtnText}>Agregar</Text>
          </TouchableOpacity>
        </View>

        {sources.length === 0 ? (
          <View style={styles.emptyCard}>
            <FileUp size={28} color={D.textMuted} strokeWidth={1.5} />
            <Text style={styles.emptyCardText}>Importa contenido para empezar</Text>
            <Text style={styles.emptyCardSub}>Agrega un enlace o texto para que la IA genere flashcards y mapas mentales automáticamente</Text>
          </View>
        ) : (
          <View style={styles.list}>
            {sources.map((src) => {
              const Icon = SOURCE_ICONS[src.type] || FileText;
              return (
                <View key={src.id} style={styles.row}>
                  <View style={[styles.rowIcon, { backgroundColor: D.macaw + '18' }]}>
                    <Icon size={18} color={D.macaw} strokeWidth={2} />
                  </View>
                  <View style={styles.rowInfo}>
                    <Text style={styles.rowTitle} numberOfLines={1}>{src.title}</Text>
                    <Text style={styles.rowMeta}>{src.type.toUpperCase()} · Listo</Text>
                  </View>
                  <TouchableOpacity onPress={() => deleteSource(src.id)} hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}>
                    <Trash2 size={16} color={D.cardinal} strokeWidth={2} />
                  </TouchableOpacity>
                </View>
              );
            })}
          </View>
        )}

        {/* Studio */}
        <View style={styles.sectionHeader}>
          <Text style={styles.sectionTitle}>Studio</Text>
        </View>
        <View style={styles.studioGrid}>
          {STUDIO_TOOLS.map((tool) => {
            const Icon = tool.icon;
            return (
              <TouchableOpacity
                key={tool.type}
                onPress={() => launchTool(tool.type)}
                activeOpacity={0.85}
                style={styles.toolCard}
                disabled={false as boolean}
              >
                <View style={[styles.toolIcon, { backgroundColor: tool.color + '22' }]}>
                  <Icon size={24} color={tool.color} strokeWidth={2} />
                </View>
                <Text style={styles.toolLabel}>{tool.label}</Text>
                <Text style={styles.toolDesc} numberOfLines={2}>{tool.desc}</Text>
                {(tool as any).soon && (
                  <View style={styles.soonBadge}><Text style={styles.soonText}>PRÓX.</Text></View>
                )}
              </TouchableOpacity>
            );
          })}
        </View>

        {/* Artifacts */}
        {artifacts.length > 0 && (
          <>
            <View style={styles.sectionHeader}>
              <Text style={styles.sectionTitle}>Artefactos creados</Text>
            </View>
            <View style={styles.list}>
              {artifacts.map((art) => {
                const Icon = art.type === 'mindmap' ? Network : art.type === 'image_occlusion' ? Eye : art.type === 'infographic' ? Sparkles : Layers;
                const color = art.type === 'mindmap' ? D.macaw : art.type === 'image_occlusion' ? D.fox : art.type === 'infographic' ? D.bee : D.green;
                const typeLabel = art.type === 'flashcards' ? 'Mazo de flashcards' : art.type === 'mindmap' ? 'Mapa mental' : art.type === 'infographic' ? 'Infografía' : 'Oclusión de imagen';
                return (
                  <View key={art.id} style={styles.row}>
                    <TouchableOpacity onPress={() => openArtifact(art)} activeOpacity={0.75} style={{ flex: 1, flexDirection: 'row', alignItems: 'center', gap: Spacing.md }}>
                      <View style={[styles.rowIcon, { backgroundColor: color + '18' }]}>
                        <Icon size={18} color={color} strokeWidth={2} />
                      </View>
                      <View style={styles.rowInfo}>
                        <Text style={styles.rowTitle} numberOfLines={1}>{art.title}</Text>
                        <Text style={styles.rowMeta}>{typeLabel}</Text>
                      </View>
                      <ChevronRight size={18} color={D.textMuted} strokeWidth={2} />
                    </TouchableOpacity>
                    <TouchableOpacity onPress={() => deleteArtifact(art.id)} hitSlop={{ top: 8, bottom: 8, left: 4, right: 4 }}>
                      <Trash2 size={16} color={D.cardinal} strokeWidth={2} />
                    </TouchableOpacity>
                  </View>
                );
              })}
            </View>
            <TouchableOpacity
              onPress={() => router.push('/(tabs)/library')}
              activeOpacity={0.85}
              style={styles.libraryLink}
            >
              <BookOpen size={20} color={D.green} strokeWidth={2} />
              <Text style={styles.libraryLinkText}>Ver todos mis mazos en la Biblioteca</Text>
              <ChevronRight size={18} color={D.textMuted} strokeWidth={2} />
            </TouchableOpacity>
          </>
        )}

        <View style={{ height: 100 }} />
      </ScrollView>

      {/* AI generation overlay */}
      {generating && (
        <View style={styles.genOverlay}>
          <View style={styles.genCard}>
            <ActivityIndicator size="large" color={D.purple} />
            <Text style={styles.genTitle}>Generando con IA...</Text>
            <Text style={styles.genStatus}>{genStatus}</Text>
          </View>
        </View>
      )}

      {/* Pre-launch Flashcards Modal */}
      <Modal visible={fcModal} animationType="slide" transparent onRequestClose={() => setFcModal(false)}>
        <View style={styles.modalOverlay}>
          <View style={styles.modalSheet}>
            <View style={styles.modalHandle} />
            <View style={styles.modalHeader}>
              <Text style={styles.modalTitle}>Crear mazo de flashcards</Text>
              <TouchableOpacity onPress={() => setFcModal(false)} hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}>
                <X size={22} color={D.textSoft} strokeWidth={2} />
              </TouchableOpacity>
            </View>
            <Text style={styles.inputLabel}>Nombre del mazo</Text>
            <TextInput
              style={styles.textInput}
              placeholder="Ej. Biología Celular"
              placeholderTextColor={D.textMuted}
              value={fcName}
              onChangeText={setFcName}
              autoFocus
            />
            <Text style={styles.inputLabel}>Ícono</Text>
            <ScrollView horizontal showsHorizontalScrollIndicator={false} style={styles.emojiScroll} contentContainerStyle={styles.emojiList}>
              {EMOJIS.map(e => (
                <TouchableOpacity key={e} onPress={() => setFcIcon(e)} style={[styles.emojiBtn, fcIcon === e && styles.emojiBtnActive]}>
                  <Text style={styles.emojiOption}>{e}</Text>
                </TouchableOpacity>
              ))}
            </ScrollView>
            <TouchableOpacity
              onPress={async () => {
                if (!id || !user || !fcName.trim()) return;
                const { data: deck, error } = await supabase
                  .from('decks')
                  .insert({ user_id: user.id, name: fcName.trim(), icon: fcIcon })
                  .select('id')
                  .single();
                if (error || !deck) { Alert.alert('Error', 'No se pudo crear el mazo'); return; }
                await supabase.from('notebook_artifacts').insert({
                  notebook_id: id, deck_id: deck.id, type: 'flashcards', title: fcName.trim(),
                });
                setFcModal(false);
                router.push(`/import?deckId=${deck.id}`);
              }}
              disabled={!fcName.trim()}
              activeOpacity={0.85}
              style={[styles.saveBtn, !fcName.trim() && styles.saveBtnDisabled]}
            >
              <Text style={styles.saveBtnText}>CONTINUAR</Text>
            </TouchableOpacity>
          </View>
        </View>
      </Modal>

      {/* Infographic Type Modal */}
      <Modal visible={infoTypeModal} animationType="slide" transparent onRequestClose={() => setInfoTypeModal(false)}>
        <View style={styles.modalOverlay}>
          <View style={styles.modalSheet}>
            <View style={styles.modalHandle} />
            <View style={styles.modalHeader}>
              <Text style={styles.modalTitle}>Tipo de infografía</Text>
              <TouchableOpacity onPress={() => setInfoTypeModal(false)} hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}>
                <X size={22} color={D.textSoft} strokeWidth={2} />
              </TouchableOpacity>
            </View>

            <TouchableOpacity
              onPress={() => generateInfographic('educational')}
              activeOpacity={0.85}
              style={styles.infoTypeCard}
            >
              <View style={[styles.toolIcon, { backgroundColor: D.bee + '22' }]}>
                <FileText size={24} color={D.bee} strokeWidth={2} />
              </View>
              <View style={{ flex: 1 }}>
                <Text style={styles.infoTypeTitle}>Educativa (Texto e iconos)</Text>
                <Text style={styles.infoTypeDesc}>Infografía estructurada con secciones, puntos clave y estadísticas. Ideal para repasar conceptos.</Text>
              </View>
              <ChevronRight size={20} color={D.textMuted} strokeWidth={2} />
            </TouchableOpacity>

            <TouchableOpacity
              onPress={() => generateInfographic('image')}
              activeOpacity={0.85}
              style={styles.infoTypeCard}
            >
              <View style={[styles.toolIcon, { backgroundColor: D.macaw + '22' }]}>
                <InfographicIcon size={24} color={D.macaw} strokeWidth={2} />
              </View>
              <View style={{ flex: 1 }}>
                <Text style={styles.infoTypeTitle}>Imagen visual (PNG)</Text>
                <Text style={styles.infoTypeDesc}>Imagen generada con IA estilo flat design con diagramas y texto. Puede tardar más en generarse.</Text>
              </View>
              <ChevronRight size={20} color={D.textMuted} strokeWidth={2} />
            </TouchableOpacity>
          </View>
        </View>
      </Modal>

      {/* Add Source Modal */}
      <Modal visible={sourceModal} animationType="slide" transparent onRequestClose={() => setSourceModal(false)}>
        <View style={styles.modalOverlay}>
          <View style={styles.modalSheet}>
            <View style={styles.modalHandle} />
            <View style={styles.modalHeader}>
              <Text style={styles.modalTitle}>Agregar fuente</Text>
              <TouchableOpacity onPress={() => setSourceModal(false)} hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}>
                <X size={22} color={D.textSoft} strokeWidth={2} />
              </TouchableOpacity>
            </View>

            <View style={styles.typeTabs}>
              <TouchableOpacity
                onPress={() => setSourceType('text')}
                style={[styles.typeTab, sourceType === 'text' && styles.typeTabActive]}
              >
                <Type size={16} color={sourceType === 'text' ? '#FFF' : D.textSoft} strokeWidth={2} />
                <Text style={[styles.typeTabText, sourceType === 'text' && styles.typeTabTextActive]}>Texto</Text>
              </TouchableOpacity>
              <TouchableOpacity
                onPress={() => setSourceType('url')}
                style={[styles.typeTab, sourceType === 'url' && styles.typeTabActive]}
              >
                <Link2 size={16} color={sourceType === 'url' ? '#FFF' : D.textSoft} strokeWidth={2} />
                <Text style={[styles.typeTabText, sourceType === 'url' && styles.typeTabTextActive]}>Enlace</Text>
              </TouchableOpacity>
            </View>

            <Text style={styles.inputLabel}>Título (opcional)</Text>
            <TextInput
              style={styles.textInput}
              placeholder="Nombre de la fuente"
              placeholderTextColor={D.textMuted}
              value={sourceTitle}
              onChangeText={setSourceTitle}
            />

            {sourceType === 'url' ? (
              <>
                <Text style={styles.inputLabel}>URL</Text>
                <TextInput
                  style={styles.textInput}
                  placeholder="https://..."
                  placeholderTextColor={D.textMuted}
                  value={sourceUrl}
                  onChangeText={setSourceUrl}
                  autoCapitalize="none"
                  keyboardType="url"
                />
                <Text style={styles.hintText}>La IA leerá el artículo y generará flashcards y mapa mental. Si no puede acceder al enlace, usará el título como tema.</Text>
              </>
            ) : (
              <>
                <Text style={styles.inputLabel}>Contenido</Text>
                <TextInput
                  style={[styles.textInput, styles.textArea]}
                  placeholder="Pega aquí el texto que quieres estudiar..."
                  placeholderTextColor={D.textMuted}
                  value={sourceContent}
                  onChangeText={setSourceContent}
                  multiline
                  numberOfLines={6}
                  textAlignVertical="top"
                />
                <Text style={styles.hintText}>La IA creará flashcards y un mapa mental con este texto.</Text>
              </>
            )}

            <TouchableOpacity
              onPress={addSource}
              disabled={sourceType === 'url' ? !sourceUrl.trim() : !sourceContent.trim()}
              activeOpacity={0.85}
              style={[styles.saveBtn, (sourceType === 'url' ? !sourceUrl.trim() : !sourceContent.trim()) && styles.saveBtnDisabled]}
            >
              <Sparkles size={16} color="#FFF" strokeWidth={2} />
              <Text style={styles.saveBtnText}>AGREGAR Y GENERAR</Text>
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
  headerTitle: { flex: 1, fontFamily: 'Nunito-ExtraBold', fontSize: FontSize.lg, fontWeight: '800', color: D.text, textAlign: 'center', marginHorizontal: Spacing.sm },
  scroll: { paddingHorizontal: Spacing.lg },
  nbInfo: { flexDirection: 'row', alignItems: 'center', gap: Spacing.md, marginBottom: Spacing.lg, marginTop: Spacing.sm },
  nbIcon: { width: 56, height: 56, borderRadius: 16, justifyContent: 'center', alignItems: 'center' },
  nbEmoji: { fontSize: 32 },
  nbInfoText: { flex: 1 },
  nbDesc: { fontFamily: 'Nunito-Regular', fontSize: FontSize.base, color: D.textSoft, marginBottom: 4, lineHeight: 20 },
  nbMeta: { fontFamily: 'Nunito-Bold', fontSize: FontSize.sm, fontWeight: '700', color: D.textMuted },

  successBanner: {
    backgroundColor: 'rgba(88,204,2,0.08)',
    borderRadius: Radius.xl,
    borderWidth: 1.5,
    borderColor: 'rgba(88,204,2,0.25)',
    padding: Spacing.md,
    marginBottom: Spacing.lg,
    gap: Spacing.sm,
  },
  successHeader: { flexDirection: 'row', alignItems: 'center', gap: Spacing.sm },
  successTitle: { flex: 1, fontFamily: 'Nunito-ExtraBold', fontSize: FontSize.base, fontWeight: '800', color: D.green },
  successSub: { fontFamily: 'Nunito-Regular', fontSize: FontSize.sm, color: D.textSoft, lineHeight: 18 },
  successActions: { flexDirection: 'row', gap: Spacing.sm, flexWrap: 'wrap' },
  successBtn: { flexDirection: 'row', alignItems: 'center', gap: 6, borderWidth: 1.5, borderRadius: 20, paddingHorizontal: 14, paddingVertical: 8 },
  successBtnText: { fontFamily: 'Nunito-Bold', fontSize: FontSize.sm, fontWeight: '700' },

  sectionHeader: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: Spacing.sm, marginTop: Spacing.lg },
  sectionTitle: { fontFamily: 'Nunito-ExtraBold', fontSize: FontSize.md, fontWeight: '800', color: D.text },
  addBtn: { flexDirection: 'row', alignItems: 'center', gap: 4, backgroundColor: 'rgba(108,79,238,0.15)', borderRadius: 20, paddingHorizontal: 12, paddingVertical: 6 },
  addBtnText: { fontFamily: 'Nunito-Bold', fontSize: FontSize.sm, fontWeight: '700', color: D.purpleLight },

  emptyCard: {
    backgroundColor: D.card, borderRadius: Radius.xl, borderWidth: 1.5, borderColor: D.cardBorder,
    padding: Spacing.xl, alignItems: 'center', gap: Spacing.sm, marginBottom: Spacing.lg,
  },
  emptyCardText: { fontFamily: 'Nunito-Bold', fontSize: FontSize.base, fontWeight: '700', color: D.textSoft },
  emptyCardSub: { fontFamily: 'Nunito-Regular', fontSize: FontSize.sm, color: D.textMuted, textAlign: 'center', lineHeight: 18 },

  list: { gap: Spacing.sm, marginBottom: Spacing.lg },
  row: {
    flexDirection: 'row', alignItems: 'center', gap: Spacing.md,
    backgroundColor: D.card, borderRadius: 14, borderWidth: 1.5, borderColor: D.cardBorder,
    padding: Spacing.md,
  },
  rowIcon: { width: 36, height: 36, borderRadius: 10, justifyContent: 'center', alignItems: 'center' },
  rowInfo: { flex: 1 },
  rowTitle: { fontFamily: 'Nunito-Bold', fontSize: FontSize.base, fontWeight: '700', color: D.text, marginBottom: 2 },
  rowMeta: { fontFamily: 'Nunito-Regular', fontSize: FontSize.xs, color: D.textMuted },

  studioGrid: { flexDirection: 'row', flexWrap: 'wrap', gap: Spacing.sm, marginBottom: Spacing.lg },
  toolCard: {
    width: (width - Spacing.lg * 2 - Spacing.sm) / 2, backgroundColor: D.card,
    borderRadius: Radius.xl, borderWidth: 1.5, borderColor: D.cardBorder,
    padding: Spacing.md, position: 'relative',
  },
  toolIcon: { width: 44, height: 44, borderRadius: 14, justifyContent: 'center', alignItems: 'center', marginBottom: Spacing.sm },
  toolLabel: { fontFamily: 'Nunito-ExtraBold', fontSize: FontSize.base, fontWeight: '800', color: D.text, marginBottom: 4 },
  toolDesc: { fontFamily: 'Nunito-Regular', fontSize: FontSize.sm, color: D.textSoft, lineHeight: 18 },
  soonBadge: { position: 'absolute', top: 12, right: 12, backgroundColor: 'rgba(255,200,0,0.15)', borderRadius: 6, paddingHorizontal: 6, paddingVertical: 2 },
  soonText: { fontFamily: 'Nunito-Bold', fontSize: 9, fontWeight: '700', color: D.bee, letterSpacing: 0.5 },

  libraryLink: {
    flexDirection: 'row', alignItems: 'center', gap: Spacing.md,
    backgroundColor: 'rgba(88,204,2,0.08)', borderRadius: 14, borderWidth: 1.5, borderColor: 'rgba(88,204,2,0.2)',
    padding: Spacing.md, marginBottom: Spacing.lg,
  },
  libraryLinkText: { flex: 1, fontFamily: 'Nunito-Bold', fontSize: FontSize.base, fontWeight: '700', color: D.green },

  genOverlay: { position: 'absolute', top: 0, left: 0, right: 0, bottom: 0, backgroundColor: 'rgba(0,0,0,0.75)', justifyContent: 'center', alignItems: 'center', zIndex: 100 },
  genCard: { backgroundColor: D.card, borderRadius: 24, padding: 32, alignItems: 'center', gap: Spacing.md, minWidth: 240, borderWidth: 1.5, borderColor: D.cardBorder },
  genTitle: { fontFamily: 'Nunito-ExtraBold', fontSize: FontSize.lg, fontWeight: '800', color: D.text },
  genStatus: { fontFamily: 'Nunito-Regular', fontSize: FontSize.sm, color: D.textSoft, textAlign: 'center' },

  modalOverlay: { flex: 1, justifyContent: 'flex-end', backgroundColor: 'rgba(0,0,0,0.6)' },
  modalSheet: { backgroundColor: D.card, borderTopLeftRadius: 24, borderTopRightRadius: 24, padding: Spacing.lg, paddingBottom: 40, maxHeight: '90%' },
  modalHandle: { width: 40, height: 4, borderRadius: 2, backgroundColor: 'rgba(255,255,255,0.15)', alignSelf: 'center', marginBottom: Spacing.lg },
  modalHeader: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: Spacing.md },
  modalTitle: { fontFamily: 'Nunito-ExtraBold', fontSize: FontSize.lg, fontWeight: '800', color: D.text },
  infoTypeCard: { flexDirection: 'row', alignItems: 'center', gap: 12, backgroundColor: D.card, borderRadius: 16, padding: Spacing.md, marginBottom: Spacing.sm },
  infoTypeTitle: { fontFamily: 'Nunito-ExtraBold', fontSize: FontSize.base, fontWeight: '800', color: D.text, marginBottom: 2 },
  infoTypeDesc: { fontFamily: 'Nunito-Regular', fontSize: FontSize.sm, color: D.textSoft, lineHeight: 18 },
  typeTabs: { flexDirection: 'row', gap: Spacing.sm, marginBottom: Spacing.md },
  typeTab: { flex: 1, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 6, paddingVertical: 10, borderRadius: 12, backgroundColor: 'rgba(255,255,255,0.05)' },
  typeTabActive: { backgroundColor: D.purple },
  typeTabText: { fontFamily: 'Nunito-Bold', fontSize: FontSize.base, fontWeight: '700', color: D.textSoft },
  typeTabTextActive: { color: '#FFFFFF' },
  inputLabel: { fontFamily: 'Nunito-Bold', fontSize: FontSize.sm, fontWeight: '700', color: D.textSoft, marginBottom: 6, marginTop: Spacing.md },
  textInput: {
    borderWidth: 1.5, borderColor: 'rgba(255,255,255,0.1)', borderRadius: 12,
    paddingHorizontal: Spacing.md, paddingVertical: 12,
    fontFamily: 'Nunito-Regular', fontSize: FontSize.base, color: D.text,
    backgroundColor: 'rgba(255,255,255,0.04)',
  },
  textArea: { minHeight: 120 },
  hintText: { fontFamily: 'Nunito-Regular', fontSize: FontSize.xs, color: D.textMuted, marginTop: 6, lineHeight: 16 },
  saveBtn: { backgroundColor: D.purple, borderRadius: 14, height: 52, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', marginTop: Spacing.lg, gap: 8 },
  saveBtnDisabled: { opacity: 0.45 },
  saveBtnText: { color: '#FFFFFF', fontFamily: 'Nunito-Bold', fontSize: FontSize.base, fontWeight: '700', letterSpacing: 0.5 },
  emojiScroll: { marginBottom: Spacing.xs },
  emojiList: { gap: Spacing.sm, paddingVertical: 4 },
  emojiBtn: { width: 44, height: 44, borderRadius: 12, justifyContent: 'center', alignItems: 'center', backgroundColor: 'rgba(255,255,255,0.05)' },
  emojiBtnActive: { backgroundColor: 'rgba(108,79,238,0.25)', borderWidth: 2, borderColor: D.purple },
  emojiOption: { fontSize: 24 },
  errorBanner: {
    backgroundColor: 'rgba(255,75,75,0.08)',
    borderRadius: Radius.xl,
    borderWidth: 1.5,
    borderColor: 'rgba(255,75,75,0.25)',
    padding: Spacing.md,
    marginBottom: Spacing.lg,
    gap: Spacing.sm,
  },
  errorHeader: { flexDirection: 'row', alignItems: 'center', gap: Spacing.sm },
  errorTitle: { flex: 1, fontFamily: 'Nunito-ExtraBold', fontSize: FontSize.base, fontWeight: '800', color: D.cardinal },
  errorSub: { fontFamily: 'Nunito-Regular', fontSize: FontSize.sm, color: D.textSoft, lineHeight: 18 },
});
