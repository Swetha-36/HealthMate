import React, { useEffect, useState } from 'react';
import { Text, View } from 'react-native';
import { useIsFocused } from '@react-navigation/native';
import { useAppTheme } from '../constants/theme';
import { emergencySosService } from '../services/emergencySosService';
import CustomInput from './common/CustomInput';
import SecondaryButton from './common/SecondaryButton';

export default function ConsentSummary({ request }) {
  const { TYPOGRAPHY } = useAppTheme();
  const focused = useIsFocused();
  if (!focused || !request?.qrActive) return null;
  return <CodeForm key={request.id} id={request.id} typography={TYPOGRAPHY}/>;
}

function CodeForm({id,typography: TYPOGRAPHY}) {
  const [code, setCode] = useState('');
  const [summary, setSummary] = useState(null);
  const [message, setMessage] = useState('');
  useEffect(() => {
    if (!summary) return undefined;
    const timer = setTimeout(() => setSummary(null), Math.min(60000, Date.parse(summary.expiresAt) - Date.now()));
    return () => clearTimeout(timer);
  }, [summary]);

  const open = async () => {
    setMessage('');
    setCode('');
    try {
      const data = await emergencySosService.openConsentQrSummary(id, code.trim());
      setSummary(data);
    } catch {
      setMessage('Access denied. Check the current code with the patient.');
    }
  };
  if (summary?.emergencyRequestId === id) return (
    <View>
      <Text style={TYPOGRAPHY.h3}>Emergency summary</Text>
      <Text style={TYPOGRAPHY.body}>Blood group {summary.bloodGroup}{'\n'}Allergies {summary.allergies}{'\n'}Conditions {summary.conditions}{'\n'}{summary.emergencyInstructions}{'\n'}{summary.emergencyContact}</Text>
      <SecondaryButton title="Close summary" onPress={() => setSummary(null)} />
    </View>
  );
  return (
    <View>
      <CustomInput label="Patient-provided emergency code" secureTextEntry autoCapitalize="none" value={code} onChangeText={setCode} />
      <SecondaryButton title="View authorized summary" disabled={!code.trim()} onPress={open} />
      {!!message && <Text style={TYPOGRAPHY.caption}>{message}</Text>}
    </View>
  );
}
