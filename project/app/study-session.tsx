import { useState, useEffect, useRef } from 'react';
import {
  View, Text, StyleSheet, TouchableOpacity, Animated,
  Image, Dimensions, ScrollView, SafeAreaView,
} from 'react-native';
import { LinearGradient } from 'expo-linear-gradient';
import Svg, { Circle } from 'react-native-svg';
import { useLocalSearchParams, router } from 'expo-router';
import { Colors, Spacing, Radius, FontSize } from '@/constants/theme';
import { X, Eye, Flag, Brain, Check } from 'lucide-react-native';
import { supabase } from '@/lib/supabase';
import { useAuth } from '@/contexts/AuthContext';

// ── Types ─────────────────────────────────────────────────────────────────────
interface Mask { x: number; y: number; w: number; h: number; label: string; }

interface Card {
  id: string;
  front: string;
  back: string;
  type: string;
  options: any;
  cloze: string | null;
  occlusion_image: string | null;
  occlusion_masks: Mask[] | null;
  front_images: string[] | null;
  back_images: string[] | null;
  stability: number;
  difficulty: number;
  reps: number;
  lapses: number;
  state: number;
  next_review: string;
  last_review: string | null;
}

type Rating = 'again' | 'hard' | 'good' | 'easy';

// ── FSRS ──────────────────────────────────────────────────────────────────────
const FSRS_W = [0.4, 0.6, 2.4, 5.8, 4.93, 0.94, 0.86, 0.01, 1.49, 0.14, 0.94, 2.18, 0.05, 0.09, 0.28, 0.26, 0.7, 2.5];
const REQUEST_RETENTION = 0.9;

function getDifficulty(rating: number, prevD: number) {
  return Math.min(Math.max(prevD - FSRS_W[4] * (rating - 3), 1), 10);
}

function getStability(rating: number, prevS: number, prevD: number, reps: number) {
  if (rating === 1) return Math.max(prevS * 0.2, 0.1);
  const ease = Math.exp(-0.1 * (prevD - 3));
  const factor = rating === 2 ? 1.2 : rating === 3 ? 2.5 : 4.0;
  return Math.max(prevS * ease * factor * (1 + 0.1 * Math.max(reps, 1)), 0.1);
}

function getInterval(stability: number) {
  const factor = Math.pow(REQUEST_RETENTION, -1) - 1;
  return Math.min(Math.max(Math.round(stability * factor), 1), 36500);
}

function applyFSRS(card: Card, rating: Rating) {
  const ratingMap: Record<Rating, number> = { again: 1, hard: 2, good: 3, easy: 4 };
  const r = ratingMap[rating];
  const newD = getDifficulty(r, card.difficulty || 5);
  const newS = getStability(r, card.stability || 0.5, newD, card.reps);
  const interval = getInterval(newS);
  const next = new Date();
  next.setDate(next.getDate() + interval);
  return { stability: newS, difficulty: newD, reps: card.reps + 1, lapses: rating === 'again' ? card.lapses + 1 : card.lapses, state: rating === 'again' ? 3 : 2, next_review: next.toISOString() };
}

function getNextLabel(card: Card, rating: Rating): string {
  if (rating === 'again') return '< 10 min';
  const ratingMap: Record<Rating, number> = { again: 1, hard: 2, good: 3, easy: 4 };
  const r = ratingMap[rating];
  const newD = getDifficulty(r, card.difficulty || 5);
  const newS = getStability(r, card.stability || 0.5, newD, card.reps);
  const days = getInterval(newS);
  if (days === 1) return '1 día';
  if (days < 7) return `${days} días`;
  if (days < 30) return `${Math.round(days / 7)} sem`;
  if (days < 365) return `${Math.round(days / 30)} meses`;
  return `${Math.round(days / 365)} años`;
}

// ── Image Occlusion ───────────────────────────────────────────────────────────
function ImageOcclusionCard({ imageUri, masks, showAnswer }: { imageUri: string; masks: Mask[]; showAnswer: boolean }) {
  return (
    <View style={occStyles.wrap}>
      <Image source={{ uri: imageUri }} style={occStyles.img} resizeMode="contain" />
      {!showAnswer && masks.map((m, i) => (
        <View key={i} style={[occStyles.mask, { left: `${m.x}%` as any, top: `${m.y}%` as any, width: `${m.w}%` as any, height: `${m.h}%` as any }]}>
          <Text style={occStyles.maskLabel}>{m.label}</Text>
        </View>
      ))}
    </View>
  );
}

const W = Dimensions.get('window').width;
const occStyles = StyleSheet.create({
  wrap: { position: 'relative', borderRadius: 14, overflow: 'hidden', alignSelf: 'center', marginVertical: 12 },
  img: { width: W - 96, height: 240, borderRadius: 14 },
  mask: { position: 'absolute', backgroundColor: '#FFB800', borderColor: '#E6A800', borderWidth: 2, borderRadius: 4, justifyContent: 'center', alignItems: 'center' },
  maskLabel: { fontFamily: 'Nunito-Bold', fontSize: 11, color: '#1C1C1E' },
});

// ── Dark palette for the study session ───────────────────────────────────────
const D = {
  bg: '#12131A',
  card: '#1E2030',
  cardBorder: '#2A2D40',
  text: '#FFFFFF',
  textSub: '#8B91B5',
  divider: '#2A2D40',
};

// ── Main Component ────────────────────────────────────────────────────────────
export default function StudySessionScreen() {
  const { deckId } = useLocalSearchParams<{ deckId?: string }>();
  const { user } = useAuth();

  const [cards, setCards] = useState<Card[]>([]);
  const [deckName, setDeckName] = useState('Revisión');
  const [currentIndex, setCurrentIndex] = useState(0);
  const [showAnswer, setShowAnswer] = useState(false);
  const [loading, setLoading] = useState(true);
  const [reviewed, setReviewed] = useState(0);
  const [correct, setCorrect] = useState(0);
  const [finished, setFinished] = useState(false);
  const [flagged, setFlagged] = useState(false);
  const [sessionStats, setSessionStats] = useState({ reviewed: 0, correct: 0, xp: 0, streak: 0, bestStreak: 0, duration: 0 });
  const startTime = useRef(Date.now());

  const opacity = useRef(new Animated.Value(1)).current;
  const translateY = useRef(new Animated.Value(0)).current;
  const answerOpacity = useRef(new Animated.Value(0)).current;

  useEffect(() => {
    const load = async () => {
      if (!user) return;
      try {
        if (deckId) {
          const { data: deck } = await supabase.from('decks').select('name').eq('id', deckId).maybeSingle();
          if (deck) setDeckName(deck.name);
        }
        let query = supabase.from('cards').select('*').lt('next_review', new Date().toISOString());
        if (deckId) query = (query as any).eq('deck_id', deckId);
        const { data, error } = await (query as any).limit(50);
        if (!error && data && data.length > 0) {
          setCards(data);
        } else if (deckId) {
          const { data: all } = await supabase.from('cards').select('*').eq('deck_id', deckId).limit(50);
          if (all) setCards(all);
        }
      } catch (_) {}
      finally { setLoading(false); }
    };
    load();
  }, [user, deckId]);

  const animateCardOut = (onDone: () => void) => {
    answerOpacity.setValue(0);
    Animated.parallel([
      Animated.timing(opacity, { toValue: 0, duration: 200, useNativeDriver: true }),
      Animated.timing(translateY, { toValue: -20, duration: 200, useNativeDriver: true }),
    ]).start(() => {
      onDone();
      translateY.setValue(20);
      Animated.parallel([
        Animated.timing(opacity, { toValue: 1, duration: 200, useNativeDriver: true }),
        Animated.timing(translateY, { toValue: 0, duration: 200, useNativeDriver: true }),
      ]).start();
    });
  };

  const revealAnswer = () => {
    setShowAnswer(true);
    Animated.timing(answerOpacity, { toValue: 1, duration: 250, useNativeDriver: true }).start();
  };

  const handleRating = async (rating: Rating) => {
    const card = cards[currentIndex];
    if (!card) return;
    const updated = applyFSRS(card, rating);
    await supabase.from('cards').update({ ...updated, last_review: new Date().toISOString() }).eq('id', card.id);
    const isCorrect = rating === 'good' || rating === 'easy';
    const nr = reviewed + 1;
    const nc = isCorrect ? correct + 1 : correct;
    setReviewed(nr);
    if (isCorrect) setCorrect(nc);
    setFlagged(false);

    animateCardOut(() => {
      if (currentIndex + 1 >= cards.length) {
        finishSession(nr, nc);
      } else {
        setCurrentIndex(i => i + 1);
        setShowAnswer(false);
      }
    });
  };

  const finishSession = async (totalReviewed: number, totalCorrect: number) => {
    if (!user) { setFinished(true); return; }
    const duration = Math.round((Date.now() - startTime.current) / 1000);
    const xpEarned = totalReviewed * 10 + (totalCorrect === totalReviewed && totalReviewed > 0 ? 50 : 0);
    let newStreak = 0;
    let newBest = 0;
    try {
      await supabase.from('study_sessions').insert({ user_id: user.id, deck_id: deckId || null, cards_reviewed: totalReviewed, correct_count: totalCorrect, duration, xp_earned: xpEarned });
      const { data: profile } = await supabase.from('profiles').select('xp, level, streak, best_streak, last_study_date').eq('id', user.id).maybeSingle();
      if (profile) {
        const today = new Date().toISOString().split('T')[0];
        const lastDate = profile.last_study_date ? new Date(profile.last_study_date).toISOString().split('T')[0] : null;
        newStreak = profile.streak || 0;
        if (lastDate !== today) {
          const yesterday = new Date();
          yesterday.setDate(yesterday.getDate() - 1);
          newStreak = lastDate === yesterday.toISOString().split('T')[0] ? newStreak + 1 : 1;
        }
        const newXP = (profile.xp || 0) + xpEarned;
        newBest = Math.max(profile.best_streak || 0, newStreak);
        await supabase.from('profiles').update({ xp: newXP, level: Math.floor(newXP / 100) + 1, streak: newStreak, best_streak: newBest, last_study_date: today }).eq('id', user.id);
      }
    } catch (_) {}
    setSessionStats({ reviewed: totalReviewed, correct: totalCorrect, xp: xpEarned, streak: newStreak, bestStreak: newBest, duration: Math.round((Date.now() - startTime.current) / 1000) });
    setFinished(true);
  };

  // ── Loading ─────────────────────────────────────────────────────────────────
  if (loading) {
    return (
      <View style={[s.screen, s.center]}>
        <Text style={s.loadingText}>Cargando...</Text>
      </View>
    );
  }

  // ── Empty ───────────────────────────────────────────────────────────────────
  if (cards.length === 0) {
    return (
      <View style={[s.screen, s.center]}>
        <Brain size={52} color={D.textSub} strokeWidth={1.5} />
        <Text style={s.emptyTitle}>No hay tarjetas pendientes</Text>
        <Text style={s.emptySub}>Vuelve más tarde o añade más tarjetas al mazo</Text>
        <TouchableOpacity onPress={() => router.back()} style={s.emptyBtn} activeOpacity={0.85}>
          <Text style={s.emptyBtnText}>Volver</Text>
        </TouchableOpacity>
      </View>
    );
  }

  // ── Finished (Results screen) ──────────────────────────────────────────────
  if (finished) {
    return <SessionResults stats={sessionStats} deckName={deckName} />;
  }

  // ── Study view ──────────────────────────────────────────────────────────────
  const card = cards[currentIndex];
  const progress = currentIndex / cards.length;
  const clozeSource = card.type === 'cloze' ? (card.cloze || card.front) : card.front;
  const frontText = card.type === 'cloze'
    ? clozeSource.replace(/\{\{c\d+::(.*?)\}\}/g, '[...]')
    : card.front;

  const backTextCloze = card.type === 'cloze'
    ? clozeSource.replace(/\{\{c\d+::(.*?)\}\}/g, '$1')
    : null;

  return (
    <SafeAreaView style={s.screen}>
      {/* Header */}
      <View style={s.header}>
        <TouchableOpacity onPress={() => router.back()} style={s.iconBtn} hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}>
          <X size={22} color={D.textSub} strokeWidth={2.5} />
        </TouchableOpacity>
        <View style={s.headerCenter}>
          <Text style={s.deckTitle} numberOfLines={1}>{deckName}</Text>
          <Text style={s.counterText}>{currentIndex + 1} / {cards.length}</Text>
        </View>
        <TouchableOpacity
          onPress={() => setFlagged(f => !f)}
          style={s.iconBtn}
          hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}
        >
          <Flag size={20} color={flagged ? Colors.warning : D.textSub} strokeWidth={2} fill={flagged ? Colors.warning : 'transparent'} />
        </TouchableOpacity>
      </View>

      {/* Progress bar */}
      <View style={s.progressTrack}>
        <Animated.View style={[s.progressFill, { width: `${progress * 100}%` as any }]} />
      </View>

      {/* Card */}
      <View style={s.cardContainer}>
        <Animated.View style={[s.card, { opacity, transform: [{ translateY }] }]}>
          {/* Question */}
          {(card.type === 'image' || card.type === 'occlusion') && card.occlusion_image ? (
            <ImageOcclusionCard imageUri={card.occlusion_image} masks={card.occlusion_masks || []} showAnswer={showAnswer} />
          ) : (
            <View style={s.questionWrap}>
              <Text style={s.questionText}>{frontText}</Text>
              {card.front_images && card.front_images.length > 0 && (
                <ScrollView horizontal showsHorizontalScrollIndicator={false} style={{ marginTop: 12 }} contentContainerStyle={{ gap: 8 }}>
                  {card.front_images.map((uri, i) => (
                    <Image key={i} source={{ uri }} style={s.cardImg} resizeMode="cover" />
                  ))}
                </ScrollView>
              )}
            </View>
          )}

          {/* Answer (animated in) */}
          {showAnswer && (
            <Animated.View style={[s.answerWrap, { opacity: answerOpacity }]}>
              <View style={s.answerDivider} />
              <Text style={s.answerText}>{backTextCloze ?? card.back}</Text>
              {card.back_images && card.back_images.length > 0 && (
                <ScrollView horizontal showsHorizontalScrollIndicator={false} style={{ marginTop: 12 }} contentContainerStyle={{ gap: 8 }}>
                  {card.back_images.map((uri, i) => (
                    <Image key={i} source={{ uri }} style={s.cardImg} resizeMode="cover" />
                  ))}
                </ScrollView>
              )}
              {card.type === 'multiple_choice' && card.options?.choices && (
                <View style={s.choicesList}>
                  {card.options.choices.map((choice: string, i: number) => {
                    const isCorrect = choice === card.back;
                    return (
                      <View key={i} style={[s.choiceItem, isCorrect && s.choiceCorrect]}>
                        {isCorrect && <Check size={15} color={Colors.fsrsEasy} strokeWidth={2.5} />}
                        <Text style={[s.choiceText, isCorrect && s.choiceTextCorrect]}>{choice}</Text>
                      </View>
                    );
                  })}
                </View>
              )}
            </Animated.View>
          )}

          {/* Reveal tap area (hidden when answer shown) */}
          {!showAnswer && (
            <TouchableOpacity onPress={revealAnswer} style={s.revealRow} activeOpacity={0.7}>
              <Eye size={18} color={D.textSub} strokeWidth={2} />
              <Text style={s.revealText}>Mostrar respuesta</Text>
            </TouchableOpacity>
          )}
        </Animated.View>
      </View>

      {/* Rating buttons */}
      {showAnswer && (
        <View style={s.ratingRow}>
          <RatingBtn label="Otra vez" sub={getNextLabel(card, 'again')} bg="#FF4B4B" shadow="#C73B3B" onPress={() => handleRating('again')} />
          <RatingBtn label="Difícil"  sub={getNextLabel(card, 'hard')}  bg="#FF9600" shadow="#C77400" onPress={() => handleRating('hard')} />
          <RatingBtn label="Bien"     sub={getNextLabel(card, 'good')}  bg="#1CB0F6" shadow="#1590CC" onPress={() => handleRating('good')} />
          <RatingBtn label="Fácil"    sub={getNextLabel(card, 'easy')}  bg="#58CC02" shadow="#45A000" onPress={() => handleRating('easy')} />
        </View>
      )}
    </SafeAreaView>
  );
}

// ── Sub-components ────────────────────────────────────────────────────────────
function RatingBtn({ label, sub, bg, shadow, onPress }: { label: string; sub: string; bg: string; shadow: string; onPress: () => void }) {
  return (
    <TouchableOpacity onPress={onPress} activeOpacity={0.85} style={[s.ratingBtn, { backgroundColor: bg, shadowColor: shadow }]}>
      <Text style={s.ratingLabel}>{label}</Text>
      <Text style={s.ratingSub}>{sub}</Text>
    </TouchableOpacity>
  );
}

function AccuracyRing({ accuracy, size = 140 }: { accuracy: number; size?: number }) {
  const stroke = 12;
  const radius = (size - stroke) / 2;
  const circ = 2 * Math.PI * radius;
  const offset = circ - (accuracy / 100) * circ;
  const color = accuracy >= 80 ? '#58CC02' : accuracy >= 50 ? '#FF9600' : '#FF4B4B';
  return (
    <View style={{ width: size, height: size, justifyContent: 'center', alignItems: 'center' }}>
      <Svg width={size} height={size} style={{ transform: [{ rotate: '-90deg' }] }}>
        <Circle cx={size / 2} cy={size / 2} r={radius} stroke="#E5E5E5" strokeWidth={stroke} fill="none" />
        <Circle
          cx={size / 2}
          cy={size / 2}
          r={radius}
          stroke={color}
          strokeWidth={stroke}
          fill="none"
          strokeDasharray={circ}
          strokeDashoffset={offset}
          strokeLinecap="round"
        />
      </Svg>
      <View style={{ position: 'absolute', alignItems: 'center' }}>
        <Text style={rStyles.ringValue}>{accuracy}%</Text>
        <Text style={rStyles.ringLabel}>Precisión</Text>
      </View>
    </View>
  );
}

function SessionResults({ stats, deckName }: { stats: { reviewed: number; correct: number; xp: number; streak: number; bestStreak: number; duration: number }; deckName: string }) {
  const accuracy = stats.reviewed > 0 ? Math.round((stats.correct / stats.reviewed) * 100) : 0;
  const incorrect = stats.reviewed - stats.correct;
  const today = new Date();
  const dateStr = today.toLocaleDateString('es', { weekday: undefined, day: 'numeric', month: 'long', year: 'numeric' });
  const durationMin = Math.max(1, Math.round(stats.duration / 60));

  return (
    <SafeAreaView style={rStyles.screen}>
      <ScrollView contentContainerStyle={rStyles.scroll} bounces={false}>
        {/* Title */}
        <Text style={rStyles.title}>¡Sesión completada! 🎉</Text>
        <Text style={rStyles.subtitle}>Hoy, {dateStr}</Text>

        {/* Accuracy ring */}
        <View style={rStyles.ringWrap}>
          <AccuracyRing accuracy={accuracy} />
        </View>

        {/* 3-column top stats */}
        <View style={rStyles.topStats}>
          <View style={rStyles.topStatItem}>
            <Text style={rStyles.topStatNum}>{stats.reviewed}</Text>
            <Text style={rStyles.topStatLabel}>Tarjetas{'\n'}revisadas</Text>
          </View>
          <View style={rStyles.topStatDivider} />
          <View style={rStyles.topStatItem}>
            <Text style={[rStyles.topStatNum, { color: '#58CC02' }]}>{stats.correct}</Text>
            <Text style={rStyles.topStatLabel}>Correctas</Text>
          </View>
          <View style={rStyles.topStatDivider} />
          <View style={rStyles.topStatItem}>
            <Text style={[rStyles.topStatNum, { color: '#FF4B4B' }]}>{incorrect}</Text>
            <Text style={rStyles.topStatLabel}>Incorrectas</Text>
          </View>
        </View>

        {/* Detail rows */}
        <View style={rStyles.detailCard}>
          <View style={rStyles.detailRow}>
            <Text style={rStyles.detailLabel}>Tiempo de estudio</Text>
            <Text style={rStyles.detailValue}>{durationMin} min</Text>
          </View>
          <View style={rStyles.detailDivider} />
          <View style={rStyles.detailRow}>
            <Text style={rStyles.detailLabel}>XP ganada</Text>
            <Text style={[rStyles.detailValue, { color: '#58CC02' }]}>+{stats.xp} XP</Text>
          </View>
          <View style={rStyles.detailDivider} />
          <View style={rStyles.detailRow}>
            <Text style={rStyles.detailLabel}>Racha todos los días</Text>
            <Text style={rStyles.detailValue}>{stats.streak} {stats.streak === 1 ? 'día' : 'días'} 🔥</Text>
          </View>
          <View style={rStyles.detailDivider} />
          <View style={rStyles.detailRow}>
            <Text style={rStyles.detailLabel}>Mejor racha</Text>
            <Text style={rStyles.detailValue}>{stats.bestStreak} {stats.bestStreak === 1 ? 'día' : 'días'} 🏆</Text>
          </View>
        </View>

        {/* Continuar */}
        <TouchableOpacity
          style={rStyles.continueBtn}
          activeOpacity={0.85}
          onPress={() => router.replace('/(tabs)/library')}
        >
          <Text style={rStyles.continueText}>Continuar</Text>
        </TouchableOpacity>

        {/* Ver resumen detallado */}
        <TouchableOpacity
          activeOpacity={0.7}
          onPress={() => router.replace('/(tabs)/stats')}
        >
          <Text style={rStyles.detailLink}>Ver resumen detallado</Text>
        </TouchableOpacity>
      </ScrollView>
    </SafeAreaView>
  );
}

// ── Styles ────────────────────────────────────────────────────────────────────
const s = StyleSheet.create({
  screen: { flex: 1, backgroundColor: D.bg },
  center: { justifyContent: 'center', alignItems: 'center', paddingHorizontal: 32 },

  // Header
  header: { flexDirection: 'row', alignItems: 'center', paddingHorizontal: 20, paddingTop: 8, paddingBottom: 4 },
  iconBtn: { width: 40, height: 40, justifyContent: 'center', alignItems: 'center' },
  headerCenter: { flex: 1, alignItems: 'center' },
  deckTitle: { fontFamily: 'Nunito-Bold', fontSize: FontSize.md, color: D.text, letterSpacing: 0.1 },
  counterText: { fontFamily: 'Nunito-Regular', fontSize: FontSize.sm, color: D.textSub, marginTop: 2 },

  // Progress
  progressTrack: { height: 4, backgroundColor: '#2A2D40', marginHorizontal: 20, borderRadius: 2, marginBottom: 12 },
  progressFill: { height: 4, borderRadius: 2, backgroundColor: '#7C6BF0' },

  // Card
  cardContainer: { flex: 1, paddingHorizontal: 20, justifyContent: 'center' },
  card: {
    backgroundColor: D.card,
    borderRadius: 24,
    borderWidth: 1,
    borderColor: D.cardBorder,
    padding: 28,
    minHeight: 320,
    justifyContent: 'space-between',
  },
  questionWrap: { flex: 1, justifyContent: 'center', alignItems: 'center', paddingVertical: 16 },
  questionText: {
    fontFamily: 'Nunito-Bold',
    fontSize: 22,
    color: D.text,
    textAlign: 'center',
    lineHeight: 32,
  },
  cardImg: { width: 110, height: 110, borderRadius: 10 },

  // Reveal
  revealRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    paddingTop: 20,
    paddingBottom: 4,
  },
  revealText: { fontFamily: 'Nunito-SemiBold', fontSize: FontSize.base, color: D.textSub },

  // Answer
  answerWrap: { marginTop: 8 },
  answerDivider: { height: 1, backgroundColor: D.divider, marginBottom: 20 },
  answerText: {
    fontFamily: 'Nunito-Bold',
    fontSize: 20,
    color: '#7C6BF0',
    textAlign: 'center',
    lineHeight: 30,
  },
  choicesList: { marginTop: 14, gap: 8 },
  choiceItem: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    borderRadius: 12,
    paddingVertical: 12,
    paddingHorizontal: 16,
    backgroundColor: '#252741',
    borderWidth: 1,
    borderColor: D.cardBorder,
  },
  choiceCorrect: { borderColor: Colors.fsrsEasy, backgroundColor: Colors.fsrsEasy + '18' },
  choiceText: { fontFamily: 'Nunito-Regular', fontSize: FontSize.base, color: D.textSub, flex: 1 },
  choiceTextCorrect: { color: Colors.fsrsEasy, fontFamily: 'Nunito-Bold' },

  // Rating buttons
  ratingRow: {
    flexDirection: 'row',
    paddingHorizontal: 16,
    paddingBottom: 24,
    paddingTop: 8,
    gap: 10,
  },
  ratingBtn: {
    flex: 1,
    borderRadius: 16,
    paddingVertical: 14,
    alignItems: 'center',
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 1,
    shadowRadius: 0,
    elevation: 4,
  },
  ratingLabel: { fontFamily: 'Nunito-ExtraBold', fontSize: 14, color: '#FFFFFF', marginBottom: 4 },
  ratingSub: { fontFamily: 'Nunito-Regular', fontSize: 11, color: 'rgba(255,255,255,0.75)' },

  // Loading / Empty
  loadingText: { fontFamily: 'Nunito-Regular', fontSize: FontSize.base, color: D.textSub },
  emptyTitle: { fontFamily: 'Nunito-Bold', fontSize: FontSize.lg, color: D.text, marginTop: 20, textAlign: 'center' },
  emptySub: { fontFamily: 'Nunito-Regular', fontSize: FontSize.base, color: D.textSub, textAlign: 'center', marginTop: 8, marginBottom: 24, lineHeight: 22 },
  emptyBtn: { backgroundColor: Colors.primary, borderRadius: 14, paddingHorizontal: 32, paddingVertical: 14 },
  emptyBtnText: { fontFamily: 'Nunito-Bold', fontSize: FontSize.base, color: '#FFF' },
});

// ── Results screen styles ────────────────────────────────────────────────────
const rStyles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: '#FFFFFF' },
  scroll: { alignItems: 'center', paddingHorizontal: 24, paddingTop: 56, paddingBottom: 32 },

  title: { fontFamily: 'Nunito-ExtraBold', fontSize: 26, color: '#4B4B4B', textAlign: 'center' },
  subtitle: { fontFamily: 'Nunito-Regular', fontSize: 15, color: '#AFAFAF', marginTop: 4, marginBottom: 24 },

  ringWrap: { marginBottom: 28 },

  // 3-column top stats
  topStats: {
    width: '100%',
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    backgroundColor: '#F7F7F7',
    borderRadius: 20,
    paddingVertical: 20,
    paddingHorizontal: 12,
    marginBottom: 16,
  },
  topStatItem: { flex: 1, alignItems: 'center' },
  topStatNum: { fontFamily: 'Nunito-ExtraBold', fontSize: 28, color: '#4B4B4B' },
  topStatLabel: { fontFamily: 'Nunito-Regular', fontSize: 12, color: '#777777', textAlign: 'center', marginTop: 4 },
  topStatDivider: { width: 1, height: 40, backgroundColor: '#E5E5E5' },

  // Detail card
  detailCard: {
    width: '100%',
    backgroundColor: '#F7F7F7',
    borderRadius: 20,
    paddingVertical: 8,
    paddingHorizontal: 20,
    marginBottom: 28,
  },
  detailRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingVertical: 16 },
  detailLabel: { fontFamily: 'Nunito-Bold', fontSize: 15, color: '#4B4B4B' },
  detailValue: { fontFamily: 'Nunito-ExtraBold', fontSize: 16, color: '#4B4B4B' },
  detailDivider: { height: 1, backgroundColor: '#E5E5E5' },

  continueBtn: {
    width: '100%',
    backgroundColor: '#7C6BF0',
    borderRadius: 16,
    paddingVertical: 18,
    alignItems: 'center',
    shadowColor: '#5A4BD6',
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 1,
    shadowRadius: 0,
    elevation: 4,
  },
  continueText: { fontFamily: 'Nunito-ExtraBold', fontSize: 17, color: '#FFFFFF' },

  detailLink: { fontFamily: 'Nunito-Bold', fontSize: 14, color: '#7C6BF0', marginTop: 18, textAlign: 'center' },

  ringValue: { fontFamily: 'Nunito-ExtraBold', fontSize: 32, color: '#4B4B4B' },
  ringLabel: { fontFamily: 'Nunito-Bold', fontSize: 13, color: '#AFAFAF', marginTop: 2 },
});
