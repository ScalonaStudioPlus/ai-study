import { useState, useEffect, useCallback, useRef } from 'react';
import {
  View, Text, StyleSheet, ScrollView, TouchableOpacity,
  SafeAreaView, Switch, Modal, Platform,
} from 'react-native';
import { ArrowLeft, Sun, Moon, Monitor, ChevronRight, Check } from 'lucide-react-native';
import { router } from 'expo-router';
import { useAuth } from '@/contexts/AuthContext';
import { useTheme } from '@/contexts/ThemeContext';
import { supabase } from '@/lib/supabase';

// ── Palette ──────────────────────────────────────────────────────────────────
const D = {
  bg: '#0D0F1F',
  card: '#161829',
  border: 'rgba(255,255,255,0.07)',
  text: '#FFFFFF',
  sub: 'rgba(255,255,255,0.45)',
  accent: '#5B5FEF',
  green: '#58CC02',
  sectionLabel: 'rgba(255,255,255,0.35)',
};

type AppearanceMode = 'light' | 'dark' | 'system';

interface Settings {
  appearance_mode: AppearanceMode;
  notifications_enabled: boolean;
  reminder_time: string;
  remind_daily: boolean;
  auto_sync: boolean;
  use_mobile_data: boolean;
}

const DEFAULT_SETTINGS: Settings = {
  appearance_mode: 'dark',
  notifications_enabled: true,
  reminder_time: '20:00',
  remind_daily: true,
  auto_sync: true,
  use_mobile_data: false,
};

// ── Row components ───────────────────────────────────────────────────────────
function ToggleRow({
  label, value, onChange, last,
}: { label: string; value: boolean; onChange: (v: boolean) => void; last?: boolean }) {
  return (
    <View style={[r.row, last && r.lastRow]}>
      <Text style={r.label}>{label}</Text>
      <Switch
        value={value}
        onValueChange={onChange}
        trackColor={{ false: 'rgba(255,255,255,0.15)', true: D.green }}
        thumbColor="#FFFFFF"
        ios_backgroundColor="rgba(255,255,255,0.15)"
      />
    </View>
  );
}

function AppearanceOption({
  icon, label, selected, onPress,
}: { icon: React.ReactNode; label: string; selected: boolean; onPress: () => void }) {
  return (
    <TouchableOpacity
      style={[r.row, selected && r.rowSelected]}
      onPress={onPress}
      activeOpacity={0.7}
    >
      <View style={r.iconSlot}>{icon}</View>
      <Text style={[r.label, { flex: 1 }]}>{label}</Text>
      {selected && (
        <View style={r.checkCircle}>
          <Check size={14} color="#FFF" strokeWidth={3} />
        </View>
      )}
    </TouchableOpacity>
  );
}

function ValueRow({
  label, value, onPress, last,
}: { label: string; value: string; onPress: () => void; last?: boolean }) {
  return (
    <TouchableOpacity style={[r.row, last && r.lastRow]} onPress={onPress} activeOpacity={0.7}>
      <Text style={[r.label, { flex: 1 }]}>{label}</Text>
      <Text style={r.valueText}>{value}</Text>
      <ChevronRight size={16} color={D.sub} strokeWidth={2} style={{ marginLeft: 4 }} />
    </TouchableOpacity>
  );
}

const r = StyleSheet.create({
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingVertical: 16,
    paddingHorizontal: 16,
    borderBottomWidth: 1,
    borderBottomColor: D.border,
  },
  lastRow: { borderBottomWidth: 0 },
  rowSelected: { backgroundColor: 'rgba(91,95,239,0.12)' },
  label: { fontFamily: 'Nunito-Bold', fontSize: 15, color: D.text },
  iconSlot: { marginRight: 14, width: 22, alignItems: 'center' },
  checkCircle: {
    width: 28, height: 28, borderRadius: 14,
    backgroundColor: D.accent, justifyContent: 'center', alignItems: 'center',
  },
  valueText: { fontFamily: 'Nunito-Regular', fontSize: 15, color: D.sub },
});

// ── Time Picker Modal ─────────────────────────────────────────────────────────
const HOURS = Array.from({ length: 24 }, (_, i) => String(i).padStart(2, '0'));
const MINUTES = ['00', '15', '30', '45'];

function TimePicker({
  visible, current, onClose, onSelect,
}: { visible: boolean; current: string; onClose: () => void; onSelect: (t: string) => void }) {
  const [hour, setHour] = useState(current.split(':')[0]);
  const [min, setMin] = useState(current.split(':')[1]);

  return (
    <Modal visible={visible} transparent animationType="fade" onRequestClose={onClose}>
      <TouchableOpacity style={tp.overlay} activeOpacity={1} onPress={onClose}>
        <View style={tp.modal} onStartShouldSetResponder={() => true}>
          <Text style={tp.title}>Hora del recordatorio</Text>
          <View style={tp.row}>
            {/* Hour */}
            <ScrollView style={tp.col} showsVerticalScrollIndicator={false}>
              {HOURS.map(h => (
                <TouchableOpacity key={h} style={[tp.item, h === hour && tp.itemActive]} onPress={() => setHour(h)}>
                  <Text style={[tp.itemText, h === hour && tp.itemTextActive]}>{h}</Text>
                </TouchableOpacity>
              ))}
            </ScrollView>
            <Text style={tp.colon}>:</Text>
            {/* Minute */}
            <ScrollView style={tp.col} showsVerticalScrollIndicator={false}>
              {MINUTES.map(m => (
                <TouchableOpacity key={m} style={[tp.item, m === min && tp.itemActive]} onPress={() => setMin(m)}>
                  <Text style={[tp.itemText, m === min && tp.itemTextActive]}>{m}</Text>
                </TouchableOpacity>
              ))}
            </ScrollView>
          </View>
          <TouchableOpacity
            style={tp.confirmBtn}
            onPress={() => { onSelect(`${hour}:${min}`); onClose(); }}
          >
            <Text style={tp.confirmText}>Confirmar</Text>
          </TouchableOpacity>
        </View>
      </TouchableOpacity>
    </Modal>
  );
}
const tp = StyleSheet.create({
  overlay: { flex: 1, backgroundColor: 'rgba(0,0,0,0.65)', justifyContent: 'center', alignItems: 'center' },
  modal: { backgroundColor: '#1E2135', borderRadius: 20, padding: 24, width: 280 },
  title: { fontFamily: 'Nunito-ExtraBold', fontSize: 17, color: D.text, textAlign: 'center', marginBottom: 16 },
  row: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', marginBottom: 20 },
  col: { maxHeight: 180, width: 70 },
  colon: { fontFamily: 'Nunito-ExtraBold', fontSize: 24, color: D.text, marginHorizontal: 8 },
  item: { paddingVertical: 10, borderRadius: 10, alignItems: 'center' },
  itemActive: { backgroundColor: D.accent },
  itemText: { fontFamily: 'Nunito-Bold', fontSize: 18, color: D.sub },
  itemTextActive: { color: D.text },
  confirmBtn: { backgroundColor: D.accent, borderRadius: 12, paddingVertical: 12, alignItems: 'center' },
  confirmText: { fontFamily: 'Nunito-ExtraBold', fontSize: 15, color: D.text },
});

// ── Main Screen ───────────────────────────────────────────────────────────────
export default function SettingsScreen() {
  const { user } = useAuth();
  const { setMode } = useTheme();
  const [settings, setSettings] = useState<Settings>(DEFAULT_SETTINGS);
  const [showTimePicker, setShowTimePicker] = useState(false);
  const saveTimeout = useRef<ReturnType<typeof setTimeout> | null>(null);

  const loadSettings = useCallback(async () => {
    if (!user) return;
    const { data } = await supabase
      .from('user_settings')
      .select('*')
      .eq('user_id', user.id)
      .maybeSingle();
    if (data) {
      setSettings({
        appearance_mode: data.appearance_mode as AppearanceMode,
        notifications_enabled: data.notifications_enabled,
        reminder_time: data.reminder_time,
        remind_daily: data.remind_daily,
        auto_sync: data.auto_sync,
        use_mobile_data: data.use_mobile_data,
      });
      if (data.appearance_mode === 'light' || data.appearance_mode === 'dark') {
        setMode(data.appearance_mode);
      }
    }
  }, [user, setMode]);

  useEffect(() => { loadSettings(); }, [loadSettings]);

  const persist = useCallback((patch: Partial<Settings>) => {
    const next = { ...settings, ...patch };
    setSettings(next);

    if (patch.appearance_mode && patch.appearance_mode !== 'system') {
      setMode(patch.appearance_mode);
    }

    if (saveTimeout.current) clearTimeout(saveTimeout.current);
    saveTimeout.current = setTimeout(async () => {
      if (!user) return;
      await supabase
        .from('user_settings')
        .upsert({ user_id: user.id, ...next, updated_at: new Date().toISOString() }, { onConflict: 'user_id' });
    }, 600);
  }, [settings, user, setMode]);

  return (
    <SafeAreaView style={s.screen}>
      {/* Header */}
      <View style={s.header}>
        <TouchableOpacity onPress={() => router.back()} style={s.backBtn} hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}>
          <ArrowLeft size={22} color={D.text} strokeWidth={2.5} />
        </TouchableOpacity>
        <Text style={s.title}>Configuración</Text>
        <View style={s.backBtn} />
      </View>

      <ScrollView contentContainerStyle={s.scroll} showsVerticalScrollIndicator={false}>

        {/* Apariencia */}
        <Text style={s.section}>Apariencia</Text>
        <View style={s.card}>
          <AppearanceOption
            icon={<Sun size={18} color={settings.appearance_mode === 'light' ? D.accent : D.sub} strokeWidth={2} />}
            label="Modo claro"
            selected={settings.appearance_mode === 'light'}
            onPress={() => persist({ appearance_mode: 'light' })}
          />
          <AppearanceOption
            icon={<Moon size={18} color={settings.appearance_mode === 'dark' ? D.accent : D.sub} strokeWidth={2} />}
            label="Modo oscuro"
            selected={settings.appearance_mode === 'dark'}
            onPress={() => persist({ appearance_mode: 'dark' })}
          />
          <AppearanceOption
            icon={<Monitor size={18} color={settings.appearance_mode === 'system' ? D.accent : D.sub} strokeWidth={2} />}
            label="Sistema"
            selected={settings.appearance_mode === 'system'}
            onPress={() => persist({ appearance_mode: 'system' })}
          />
        </View>

        {/* Notificaciones */}
        <Text style={s.section}>Notificaciones</Text>
        <View style={s.card}>
          <ToggleRow
            label="Recordatorios de estudio"
            value={settings.notifications_enabled}
            onChange={v => persist({ notifications_enabled: v })}
          />
          <ValueRow
            label="Hora del recordatorio"
            value={settings.reminder_time}
            onPress={() => setShowTimePicker(true)}
          />
          <ToggleRow
            label="Recordar todos los días"
            value={settings.remind_daily}
            onChange={v => persist({ remind_daily: v })}
            last
          />
        </View>

        {/* Datos */}
        <Text style={s.section}>Datos</Text>
        <View style={s.card}>
          <ToggleRow
            label="Sincronización automática"
            value={settings.auto_sync}
            onChange={v => persist({ auto_sync: v })}
          />
          <ToggleRow
            label="Usar datos móviles"
            value={settings.use_mobile_data}
            onChange={v => persist({ use_mobile_data: v })}
            last
          />
        </View>

      </ScrollView>

      <TimePicker
        visible={showTimePicker}
        current={settings.reminder_time}
        onClose={() => setShowTimePicker(false)}
        onSelect={t => persist({ reminder_time: t })}
      />
    </SafeAreaView>
  );
}

const s = StyleSheet.create({
  screen: { flex: 1, backgroundColor: D.bg },
  scroll: { paddingHorizontal: 20, paddingBottom: 40 },

  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 20,
    paddingTop: 16,
    paddingBottom: 12,
  },
  backBtn: { width: 32 },
  title: { fontFamily: 'Nunito-ExtraBold', fontSize: 20, color: D.text },

  section: {
    fontFamily: 'Nunito-Bold',
    fontSize: 13,
    color: D.sectionLabel,
    textTransform: 'uppercase',
    letterSpacing: 0.8,
    marginTop: 20,
    marginBottom: 8,
    marginLeft: 4,
  },
  card: {
    backgroundColor: D.card,
    borderRadius: 18,
    borderWidth: 1,
    borderColor: D.border,
    overflow: 'hidden',
  },
});
