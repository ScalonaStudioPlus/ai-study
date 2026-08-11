import { useState, useEffect, useCallback, useRef } from 'react';
import {
  View, Text, StyleSheet, TouchableOpacity, ScrollView,
  ActivityIndicator, Dimensions, Image, Platform, Alert,
} from 'react-native';
import { router, useLocalSearchParams } from 'expo-router';
import { supabase } from '@/lib/supabase';
import { Spacing, FontSize } from '@/constants/theme';
import { ChevronLeft, Sparkles, TrendingUp, Download } from 'lucide-react-native';
import * as Sharing from 'expo-sharing';
import * as MediaLibrary from 'expo-media-library';
import * as FileSystem from 'expo-file-system/legacy';

type ViewRef = View | ScrollView | null;

const D = {
  bg: '#0D0F1F',
  card: '#191B30',
  cardLight: '#1F2138',
  text: '#FFFFFF',
  textSoft: 'rgba(255,255,255,0.65)',
  textMuted: 'rgba(255,255,255,0.40)',
  purple: '#6C4FEE',
  blue: '#1CB0F6',
  green: '#58CC02',
  orange: '#FF9600',
  red: '#FF4B4B',
  teal: '#14B8A6',
};

const { width } = Dimensions.get('window');

const themes: Record<string, { primary: string; gradient: string; soft: string }> = {
  purple: { primary: D.purple, gradient: '#8B6FF0', soft: 'rgba(108,79,238,0.12)' },
  blue: { primary: D.blue, gradient: '#4FC3F7', soft: 'rgba(28,176,246,0.12)' },
  green: { primary: D.green, gradient: '#7ED957', soft: 'rgba(88,204,2,0.12)' },
  orange: { primary: D.orange, gradient: '#FFB347', soft: 'rgba(255,150,0,0.12)' },
  red: { primary: D.red, gradient: '#FF7373', soft: 'rgba(255,75,75,0.12)' },
  teal: { primary: D.teal, gradient: '#2DD4BF', soft: 'rgba(20,184,166,0.12)' },
};

interface InfographicSection {
  icon: string;
  title: string;
  items: string[];
  highlight?: string;
}

interface InfographicData {
  title: string;
  subtitle: string;
  colorTheme: string;
  sections: InfographicSection[];
  keyStats: { value: string; label: string }[];
  summary: string;
}

interface ImageInfographicData {
  title: string;
  imageBase64?: string;
  svg?: string;
  prompt?: string;
}

async function saveDataUriToGallery(dataUri: string, fileName: string) {
  const base64Data = dataUri.replace(/^data:image\/\w+;base64,/, '');
  const fileUri = `${FileSystem.cacheDirectory}${fileName}`;
  await FileSystem.writeAsStringAsync(fileUri, base64Data, {
    encoding: FileSystem.EncodingType.Base64,
  });
  if (await Sharing.isAvailableAsync()) {
    await Sharing.shareAsync(fileUri, {
      mimeType: 'image/png',
      dialogTitle: 'Guardar infografía',
    });
  }
  try {
    const { status } = await MediaLibrary.requestPermissionsAsync();
    if (status === 'granted') {
      const asset = await MediaLibrary.createAssetAsync(fileUri);
      await MediaLibrary.createAlbumAsync('StudyApp', asset, false);
    }
  } catch { /* sharing already handled */ }
}

function triggerWebDownload(href: string, fileName: string) {
  const link = document.createElement('a');
  link.href = href;
  link.download = fileName;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
}

export default function InfographicScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const [loading, setLoading] = useState(true);
  const [data, setData] = useState<InfographicData | null>(null);
  const [imageData, setImageData] = useState<ImageInfographicData | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [downloading, setDownloading] = useState(false);
  const scrollRef = useRef<ScrollView>(null);
  const contentRef = useRef<View>(null);

  const load = useCallback(async () => {
    if (!id) return;
    try {
      const { data: row, error: err } = await supabase
        .from('notebook_artifacts')
        .select('title, metadata')
        .eq('id', id)
        .maybeSingle();
      if (err || !row) { setError('No se pudo cargar'); return; }
      const meta = row.metadata || {};
      const info = meta.infographic;
      const infogType = meta.infographicType;
      if (!info) { setError('No hay datos de infografía'); return; }
      if (infogType === 'image' || info.imageBase64) {
        setImageData(info as ImageInfographicData);
      } else if (info.title && info.sections) {
        setData(info as InfographicData);
      } else {
        setError('No hay datos de infografía válidos');
      }
    } catch {
      setError('Error al cargar');
    } finally {
      setLoading(false);
    }
  }, [id]);

  useEffect(() => { load(); }, [load]);

  const theme = data ? (themes[data.colorTheme] || themes.purple) : themes.purple;

  const handleDownloadImage = async () => {
    if (!imageData?.imageBase64 && !imageData?.svg) return;
    setDownloading(true);
    try {
      // SVG infographics: render to PNG via canvas on web, or save SVG directly on native
      const isSvg = !!imageData?.svg || imageData?.imageBase64?.startsWith('data:image/svg+xml');
      const fileName = `infografia_${Date.now()}.${isSvg ? 'svg' : 'png'}`;

      if (Platform.OS === 'web' && isSvg && imageData?.svg) {
        // Render SVG to PNG via canvas for higher quality download
        try {
          const svgBlob = new Blob([imageData.svg], { type: 'image/svg+xml' });
          const svgUrl = URL.createObjectURL(svgBlob);
          const img = document.createElement('img') as HTMLImageElement;
          img.crossOrigin = 'anonymous';
          await new Promise<void>((resolve, reject) => {
            img.onload = () => resolve();
            img.onerror = () => reject(new Error('No se pudo renderizar el SVG'));
            img.src = svgUrl;
          });
          const canvas = document.createElement('canvas');
          const scale = 2;
          canvas.width = 800 * scale;
          canvas.height = 1130 * scale;
          const ctx = canvas.getContext('2d');
          if (!ctx) throw new Error('No se pudo crear el canvas');
          ctx.fillStyle = '#FFFFFF';
          ctx.fillRect(0, 0, canvas.width, canvas.height);
          ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
          URL.revokeObjectURL(svgUrl);
          canvas.toBlob((blob) => {
            if (blob) {
              const pngUrl = URL.createObjectURL(blob);
              triggerWebDownload(pngUrl, `infografia_${Date.now()}.png`);
              setTimeout(() => URL.revokeObjectURL(pngUrl), 1000);
            }
          }, 'image/png');
        } catch {
          // Fallback: download as SVG file
          const svgBlob = new Blob([imageData.svg!], { type: 'image/svg+xml' });
          const svgUrl = URL.createObjectURL(svgBlob);
          triggerWebDownload(svgUrl, fileName);
          setTimeout(() => URL.revokeObjectURL(svgUrl), 1000);
        }
      } else if (Platform.OS === 'web' && imageData?.imageBase64) {
        triggerWebDownload(imageData.imageBase64, fileName);
      } else if (imageData?.svg) {
        // Native: save SVG as file then share
        const fileUri = `${FileSystem.cacheDirectory}${fileName}`;
        await FileSystem.writeAsStringAsync(fileUri, imageData.svg, {
          encoding: FileSystem.EncodingType.UTF8,
        });
        if (await Sharing.isAvailableAsync()) {
          await Sharing.shareAsync(fileUri, {
            mimeType: 'image/svg+xml',
            dialogTitle: 'Guardar infografía',
          });
        }
      } else if (imageData?.imageBase64) {
        await saveDataUriToGallery(imageData.imageBase64, fileName);
      }
    } catch (e: any) {
      if (Platform.OS === 'web') {
        setError('No se pudo descargar la imagen: ' + (e?.message || 'error'));
      } else {
        Alert.alert('Error', 'No se pudo guardar la imagen: ' + (e?.message || 'error desconocido'));
      }
    } finally {
      setDownloading(false);
    }
  };

  const handleDownloadEducational = async () => {
    if (!contentRef.current) return;
    setDownloading(true);
    try {
      const fileName = `infografia_${Date.now()}.png`;

      if (Platform.OS === 'web') {
        // On web, use html-to-image to capture the DOM node
        const { toPng } = await import('html-to-image');
        // Find the rendered DOM node on web.
        let domNode: HTMLElement | null = null;
        try {
          // react-native-web stores the DOM node in _nativeTag on the ref
          const refAny = contentRef.current as any;
          domNode = refAny?._nativeTag?.node || refAny?._elementRef?.current || refAny?.__node || null;
          if (!domNode && refAny?._nativeTag) {
            domNode = refAny._nativeTag as HTMLElement;
          }
        } catch {}
        if (!domNode) {
          domNode = document.getElementById('infographic-content') ||
            document.querySelector('[data-infographic-content]');
        }
        if (domNode) {
          const dataUrl = await toPng(domNode, {
            backgroundColor: D.bg,
            pixelRatio: 2,
            cacheBust: true,
          });
          triggerWebDownload(dataUrl, fileName);
        } else {
          throw new Error('No se pudo encontrar el elemento para exportar');
        }
      } else {
        // On native, use react-native-view-shot
        const { captureRef } = await import('react-native-view-shot');
        const uri = await captureRef(contentRef, {
          format: 'png',
          quality: 1,
          result: 'data-uri',
        });
        await saveDataUriToGallery(uri as string, fileName);
      }
    } catch (e: any) {
      if (Platform.OS === 'web') {
        setError('No se pudo exportar: ' + (e?.message || 'error'));
      } else {
        Alert.alert('Error', 'No se pudo exportar la infografía: ' + (e?.message || 'error desconocido'));
      }
    } finally {
      setDownloading(false);
    }
  };

  if (loading) {
    return (
      <View style={s.root}>
        <View style={s.header}>
          <TouchableOpacity onPress={() => router.back()} hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}>
            <ChevronLeft size={24} color={D.text} strokeWidth={2.5} />
          </TouchableOpacity>
          <Text style={s.headerTitle}>Infografía</Text>
          <View style={{ width: 36 }} />
        </View>
        <View style={s.centerContainer}>
          <ActivityIndicator size="large" color={D.purple} />
        </View>
      </View>
    );
  }

  if (error || (!data && !imageData)) {
    return (
      <View style={s.root}>
        <View style={s.header}>
          <TouchableOpacity onPress={() => router.back()} hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}>
            <ChevronLeft size={24} color={D.text} strokeWidth={2.5} />
          </TouchableOpacity>
          <Text style={s.headerTitle}>Infografía</Text>
          <View style={{ width: 36 }} />
        </View>
        <View style={s.centerContainer}>
          <Text style={s.errorTitle}>No hay infografía</Text>
          <Text style={s.errorSub}>{error || 'Esta infografía aún no tiene contenido.'}</Text>
        </View>
      </View>
    );
  }

  // Image type infographic
  if (imageData) {
    return (
      <View style={s.root}>
        <View style={s.header}>
          <TouchableOpacity onPress={() => router.back()} hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}>
            <ChevronLeft size={24} color={D.text} strokeWidth={2.5} />
          </TouchableOpacity>
          <Text style={s.headerTitle} numberOfLines={1}>Infografía</Text>
          <View style={{ width: 36 }} />
        </View>

        <ScrollView
          ref={scrollRef}
          style={s.scroll}
          contentContainerStyle={s.scrollContent}
          showsVerticalScrollIndicator={false}
        >
          <View style={[s.hero, { backgroundColor: theme.soft, borderColor: theme.primary + '30' }]}>
            <View style={[s.heroBadge, { backgroundColor: theme.primary + '20' }]}>
              <Sparkles size={14} color={theme.primary} strokeWidth={2.5} />
              <Text style={[s.heroBadgeText, { color: theme.gradient }]}>Infografía Visual</Text>
            </View>
            <Text style={s.heroTitle}>{imageData.title}</Text>
          </View>

          {imageData.imageBase64 ? (
            <View style={s.imageContainer}>
              <Image
                source={{ uri: imageData.imageBase64 }}
                style={s.infographicImage}
                resizeMode="contain"
              />
            </View>
          ) : (
            <View style={s.centerContainer}>
              <Text style={s.errorSub}>No se pudo cargar la imagen.</Text>
            </View>
          )}

          {imageData.imageBase64 && (
            <TouchableOpacity
              onPress={handleDownloadImage}
              disabled={downloading}
              activeOpacity={0.85}
              style={s.downloadBtn}
            >
              {downloading ? (
                <ActivityIndicator size="small" color="#FFF" />
              ) : (
                <Download size={18} color="#FFF" strokeWidth={2} />
              )}
              <Text style={s.downloadBtnText}>Descargar PNG</Text>
            </TouchableOpacity>
          )}

          <View style={{ height: 40 }} />
        </ScrollView>
      </View>
    );
  }

  // Educational (text + icons) infographic
  const eduData = data!;

  return (
    <View style={s.root}>
      <View style={s.header}>
        <TouchableOpacity onPress={() => router.back()} hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}>
          <ChevronLeft size={24} color={D.text} strokeWidth={2.5} />
        </TouchableOpacity>
        <Text style={s.headerTitle} numberOfLines={1}>Infografía</Text>
        <View style={{ width: 36 }} />
      </View>

      <ScrollView
        ref={scrollRef}
        style={s.scroll}
        contentContainerStyle={s.scrollContent}
        showsVerticalScrollIndicator={false}
      >
        <View
          ref={contentRef}
          nativeID="infographic-content"
          data-infographic-content="true"
          style={{ backgroundColor: D.bg, paddingBottom: 20 }}
        >
          {/* Hero */}
          <View style={[s.hero, { backgroundColor: theme.soft, borderColor: theme.primary + '30' }]}>
            <View style={[s.heroBadge, { backgroundColor: theme.primary + '20' }]}>
              <Sparkles size={14} color={theme.primary} strokeWidth={2.5} />
              <Text style={[s.heroBadgeText, { color: theme.gradient }]}>Infografía Educativa</Text>
            </View>
            <Text style={s.heroTitle}>{eduData.title}</Text>
            {eduData.subtitle ? <Text style={s.heroSubtitle}>{eduData.subtitle}</Text> : null}
          </View>

          {/* Key Stats */}
          {eduData.keyStats && eduData.keyStats.length > 0 && (
            <View style={s.statsRow}>
              {eduData.keyStats.map((stat, i) => (
                <View key={i} style={[s.statCard, { backgroundColor: theme.soft, borderColor: theme.primary + '25' }]}>
                  <Text style={[s.statValue, { color: theme.gradient }]}>{stat.value}</Text>
                  <Text style={s.statLabel} numberOfLines={2}>{stat.label}</Text>
                </View>
              ))}
            </View>
          )}

          {/* Sections */}
          {eduData.sections.map((section, idx) => (
            <View key={idx} style={[s.sectionCard, { borderLeftColor: theme.primary }]}>
              <View style={s.sectionHeader}>
                <Text style={s.sectionIcon}>{section.icon}</Text>
                <Text style={s.sectionTitle}>{section.title}</Text>
              </View>
              {section.items.map((item, i) => (
                <View key={i} style={s.itemRow}>
                  <View style={[s.itemDot, { backgroundColor: theme.primary }]} />
                  <Text style={s.itemText}>{item}</Text>
                </View>
              ))}
              {section.highlight ? (
                <View style={[s.highlightBox, { backgroundColor: theme.soft }]}>
                  <TrendingUp size={14} color={theme.gradient} strokeWidth={2.5} />
                  <Text style={[s.highlightText, { color: theme.gradient }]}>{section.highlight}</Text>
                </View>
              ) : null}
            </View>
          ))}

          {/* Summary */}
          <View style={[s.summaryBox, { backgroundColor: theme.primary + '15', borderColor: theme.primary + '30' }]}>
            <Text style={s.summaryLabel}>Resumen</Text>
            <Text style={s.summaryText}>{eduData.summary}</Text>
          </View>
        </View>

        {/* Download button (outside capture ref) */}
        <TouchableOpacity
          onPress={handleDownloadEducational}
          disabled={downloading}
          activeOpacity={0.85}
          style={s.downloadBtn}
        >
          {downloading ? (
            <ActivityIndicator size="small" color="#FFF" />
          ) : (
            <Download size={18} color="#FFF" strokeWidth={2} />
          )}
          <Text style={s.downloadBtnText}>Descargar PNG</Text>
        </TouchableOpacity>

        <View style={{ height: 40 }} />
      </ScrollView>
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
  centerContainer: { flex: 1, justifyContent: 'center', alignItems: 'center', padding: 40 },
  scroll: { flex: 1 },
  scrollContent: { padding: Spacing.lg, paddingBottom: 60 },
  hero: {
    borderRadius: 20, padding: Spacing.xl, marginBottom: Spacing.md,
    borderWidth: 1.5, alignItems: 'center',
  },
  heroBadge: {
    flexDirection: 'row', alignItems: 'center', gap: 6,
    paddingHorizontal: 12, paddingVertical: 6, borderRadius: 20, marginBottom: Spacing.md,
  },
  heroBadgeText: { fontFamily: 'Nunito-Bold', fontSize: 11, fontWeight: '700', letterSpacing: 0.5 },
  heroTitle: { fontFamily: 'Nunito-ExtraBold', fontSize: 24, fontWeight: '800', color: D.text, textAlign: 'center', lineHeight: 30, marginBottom: 8 },
  heroSubtitle: { fontFamily: 'Nunito-Regular', fontSize: FontSize.sm, color: D.textSoft, textAlign: 'center', lineHeight: 20 },
  statsRow: { flexDirection: 'row', flexWrap: 'wrap', gap: Spacing.sm, marginBottom: Spacing.md },
  statCard: {
    flex: 1, minWidth: (width - Spacing.lg * 2 - Spacing.sm * 2) / 3,
    borderRadius: 14, padding: Spacing.md, borderWidth: 1.5, alignItems: 'center',
  },
  statValue: { fontFamily: 'Nunito-ExtraBold', fontSize: 22, fontWeight: '800', marginBottom: 4 },
  statLabel: { fontFamily: 'Nunito-Regular', fontSize: 11, color: D.textSoft, textAlign: 'center', lineHeight: 14 },
  sectionCard: {
    backgroundColor: D.card, borderRadius: 16, padding: Spacing.lg,
    marginBottom: Spacing.md, borderLeftWidth: 3,
  },
  sectionHeader: { flexDirection: 'row', alignItems: 'center', gap: 10, marginBottom: Spacing.md },
  sectionIcon: { fontSize: 22 },
  sectionTitle: { fontFamily: 'Nunito-ExtraBold', fontSize: FontSize.base, fontWeight: '800', color: D.text, flex: 1 },
  itemRow: { flexDirection: 'row', alignItems: 'flex-start', gap: 10, marginBottom: 8, paddingLeft: 4 },
  itemDot: { width: 6, height: 6, borderRadius: 3, marginTop: 7 },
  itemText: { flex: 1, fontFamily: 'Nunito-Regular', fontSize: FontSize.sm, color: D.textSoft, lineHeight: 20 },
  highlightBox: {
    flexDirection: 'row', alignItems: 'center', gap: 8,
    marginTop: Spacing.sm, padding: 12, borderRadius: 12,
  },
  highlightText: { flex: 1, fontFamily: 'Nunito-Bold', fontSize: 12, fontWeight: '700', lineHeight: 17 },
  summaryBox: {
    borderRadius: 16, padding: Spacing.lg, marginTop: Spacing.sm, borderWidth: 1.5,
  },
  summaryLabel: { fontFamily: 'Nunito-Bold', fontSize: 11, fontWeight: '700', color: D.textMuted, letterSpacing: 1, marginBottom: 8 },
  summaryText: { fontFamily: 'Nunito-Regular', fontSize: FontSize.sm, color: D.textSoft, lineHeight: 22 },
  errorTitle: { fontFamily: 'Nunito-ExtraBold', fontSize: FontSize.lg, fontWeight: '800', color: D.text, marginBottom: 8 },
  errorSub: { fontFamily: 'Nunito-Regular', fontSize: FontSize.sm, color: D.textSoft, textAlign: 'center' },
  imageContainer: {
    borderRadius: 16, overflow: 'hidden', backgroundColor: D.card,
    borderWidth: 1.5, borderColor: 'rgba(255,255,255,0.08)',
  },
  infographicImage: {
    width: '100%', height: undefined, aspectRatio: 1024 / 1280,
    borderRadius: 14,
  },
  downloadBtn: {
    flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8,
    backgroundColor: D.purple, borderRadius: 14, paddingVertical: 14,
    marginTop: Spacing.md,
  },
  downloadBtnText: { fontFamily: 'Nunito-Bold', fontSize: FontSize.base, fontWeight: '700', color: '#FFFFFF' },
});
