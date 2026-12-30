import React, { useEffect, useRef, useState } from 'react';
import { AppState, View, Text, Pressable, ScrollView, TextInput } from 'react-native';
import { useIsFocused } from '@react-navigation/native';
import { Mic } from 'lucide-react-native';
import { createThemedStyles, useAppTheme } from '../../constants/theme';
import { useAppData } from '../../hooks/useAppData';
import { isMedminiEnabled } from '../../constants/featureFlags';
import { useLanguage } from '../../contexts/LanguageContext';
import {
  getVoiceInputCapabilities,
  startVoiceDictation,
} from '../../services/medminiSpeechService';
import { staffIntent, label, ordinal } from '../../services/medminiIntent';

const styles = createThemedStyles(({ COLORS: C, TYPOGRAPHY: T }) => ({
  row: { flexDirection: 'row', alignItems: 'center', flexWrap: 'wrap', gap: 5 },
  box: { padding: 8, gap: 6, backgroundColor: C.surface },
  button: {
    minHeight: 44,
    minWidth: 44,
    paddingHorizontal: 10,
    justifyContent: 'center',
    alignItems: 'center',
    borderRadius: 14,
    backgroundColor: C.primarySoft,
  },
  chosen: { backgroundColor: C.primaryFill },
  selected: { color: C.qrPaper },
  title: { ...T.caption, fontWeight: '700', color: C.primary },
  body: { ...T.caption, color: C.textSecondary },
  input: {
    ...T.body,
    flex: 1,
    minWidth: 95,
    minHeight: 44,
    color: C.textPrimary,
    borderBottomWidth: 1,
    borderColor: C.border,
  },
  list: { maxHeight: 144 },
}));
export function LanguageBar({ value, onChange, disabled }) {
  const s = styles();
  return (
    <View style={s.row}>
      {[
        ['en-IN', 'English'],
        ['te-IN', 'తెలుగు'],
        ['hi-IN', 'हिन्दी'],
      ].map(([code, name]) => {
        const selected = value.startsWith(code.slice(0, 2));
        return (
          <Pressable
            key={code}
            accessibilityRole="button"
            accessibilityState={{ selected }}
            disabled={disabled}
            style={[s.button, selected && s.chosen]}
            onPress={() => onChange(code)}
          >
            <Text style={[s.title, selected && s.selected]}>{name}</Text>
          </Pressable>
        );
      })}
    </View>
  );
}
export function Choices({ items, choose }) {
  const s = styles();
  if (!items.length) return null;
  return (
    <ScrollView style={s.list} keyboardShouldPersistTaps="handled">
      {items.map((item, i) => (
        <Pressable key={i} accessibilityRole="button" style={s.button} onPress={() => choose(item)}>
          <Text style={s.title}>
            {i + 1}. {item.label}
          </Text>
        </Pressable>
      ))}
    </ScrollView>
  );
}

// Staff navigation uses only the mounted workspace's authorized rows, never patient chat.
export function WorkspaceVoice(props) {
  const { authSession: a } = useAppData();
  const focused = useIsFocused();
  if (!['desk', 'stock'].includes(props.scope) && a?.role !== props.scope) return null;
  if (!isMedminiEnabled() || !focused || !a?.authenticated || !props.enabled) return null;
  return (
    <Panel
      key={[a.userId, a.role, a.hospitalId, a.doctorId, a.ambulanceId, props.scope].join(':')}
      {...props}
      role={a.role}
    />
  );
}
function Panel({ role, scope, rows = [], grants, navigation, onTab, onPick, hint }) {
  const { speechLang } = useLanguage();
  const { COLORS } = useAppTheme();
  const s = styles();
  const [language, languageSet] = useState(speechLang || 'en-IN');
  const [open, show] = useState(false);
  const [text, setText] = useState('');
  const [note, setNote] = useState('');
  const [items, setItems] = useState([]);
  const [listening, listen] = useState(false);
  const mic = useRef(null),
    epoch = useRef(0),
    latest = useRef(null);
  const caps = getVoiceInputCapabilities();
  useEffect(() => {
    const stop = () => {
      epoch.current++;
      mic.current?.abort();
      mic.current = null;
    };
    const sub = AppState.addEventListener('change', (state) => {
      if (state === 'background') {
        stop();
        listen(false);
        show(false);
        setText('');
        setItems([]);
      }
    });
    return () => {
      sub.remove();
      stop();
    };
  }, []);
  function close() {
    epoch.current++;
    mic.current?.abort();
    mic.current = null;
    listen(false);
    setItems([]);
    setText('');
    setNote('');
    show(false);
  }
  function pick(id, tab) {
    const row = rows.find((r) => r.id === id && r.workspaceTab === tab);
    if (!row) {
      setItems([]);
      setNote('Record no longer available.');
      return;
    }
    close();
    onPick(row);
  }
  function run(input) {
    const index = ordinal(input);
    if (items.length && index >= 0) {
      if (items[index]) pick(items[index].id, items[index].tab);
      else setNote('Choose a listed number.');
      return;
    }
    const out = staffIntent(input, role, scope, rows, grants);
    if (out?.tab) {
      close();
      onTab(out.tab);
      return;
    }
    if (out?.route) {
      close();
      navigation.navigate(out.route);
      return;
    }
    if (out?.back) {
      close();
      navigation.goBack();
      return;
    }
    if (out?.matches?.length === 1) {
      pick(out.matches[0].id, out.matches[0].workspaceTab);
      return;
    }
    setItems(
      (out?.matches || []).map((row) => ({ id: row.id, tab: row.workspaceTab, label: label(row) }))
    );
    setNote(out?.matches?.length ? 'Choose a record' : 'No match in this workspace.');
  }
  useEffect(() => {
    latest.current = run;
  });
  async function speak() {
    if (listening) {
      mic.current?.stop();
      return;
    }
    const key = ++epoch.current;
    const current = () => key === epoch.current;
    listen(true);
    setNote('Listening…');
    const ctrl = await startVoiceDictation({
      language,
      isCurrent: current,
      onComplete: (r) => {
        if (!current()) return;
        listen(false);
        mic.current = null;
        setText(r.finalText);
        setNote(r.feedback || '');
        if (r.confirmed) latest.current?.(r.finalText);
      },
      onError: (msg) => {
        if (current()) {
          listen(false);
          setNote(msg);
        }
      },
    });
    if (current()) mic.current = ctrl;
    else ctrl?.abort();
  }
  if (!open)
    return (
      <Pressable accessibilityRole="button" style={s.button} onPress={() => show(true)}>
        <Text style={s.title}>Medmini · Voice navigation</Text>
      </Pressable>
    );
  return (
    <View style={s.box}>
      <View style={s.row}>
        <LanguageBar value={language} onChange={languageSet} disabled={listening} />
        <Pressable accessibilityRole="button" style={s.button} onPress={close}>
          <Text style={s.title}>Close</Text>
        </Pressable>
      </View>
      <Text style={s.body}>
        {hint} ·{' '}
        {caps.available
          ? 'Speech may use device or browser services. Type private names instead.'
          : caps.unavailableMessage}
      </Text>
      <View style={s.row}>
        <TextInput
          style={s.input}
          value={text}
          editable={!listening}
          accessibilityLabel="Workspace destination"
          onChangeText={(v) => {
            setText(v);
            setItems([]);
          }}
          onSubmitEditing={() => run(text)}
        />
        {caps.available && (
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Speak"
            style={s.button}
            onPress={speak}
          >
            <Mic size={18} color={COLORS.primary} />
          </Pressable>
        )}
        <Pressable
          accessibilityRole="button"
          style={s.button}
          disabled={listening}
          onPress={() => run(text)}
        >
          <Text style={s.title}>Open</Text>
        </Pressable>
      </View>
      {!!note && <Text style={s.body}>{note}</Text>}
      {!listening && <Choices items={items} choose={(item) => pick(item.id, item.tab)} />}
    </View>
  );
}

export function prioritize(rows, id) {
  return id ? [...rows].sort((a, b) => Number(b.id === id) - Number(a.id === id)) : rows;
}
export function focusedRows(rows, id) {
  return id ? rows.filter((r) => r.id === id) : rows;
}
export function FocusBanner({ id, navigation, rows }) {
  const s = styles();
  if (!id) return null;
  return (
    <Pressable
      accessibilityRole="button"
      style={s.button}
      onPress={() => navigation.setParams({ focusId: undefined })}
    >
      <Text style={s.title}>
        {rows.some((r) => r.id === id) ? 'Selected record' : 'Record unavailable'} · Show all
      </Text>
    </Pressable>
  );
}
