import React, {useCallback, useEffect, useState} from 'react';
import {ScrollView, Switch, Text, View} from 'react-native';
import {SafeAreaView} from 'react-native-safe-area-context';
import AppHeader from '../components/common/AppHeader';
import Card from '../components/common/Card';
import CustomInput from '../components/common/CustomInput';
import SecondaryButton from '../components/common/SecondaryButton';
import {useAppTheme} from '../constants/theme';
import {apiRequest, isRemoteEnabled} from '../services/apiClient';

const kinds = {age:'Verify adult age', access:'Access information', correction:'Correct information', erasure:'Request erasure',
  withdrawal:'Withdraw other permissions', grievance:'Raise a grievance', nomination:'Nominate someone',
  revoke_nomination:'Revoke nomination', guardian:'Verify guardianship', export:'Request a copy'};

export default function PrivacyScreen({navigation}) {
  const {COLORS, TYPOGRAPHY} = useAppTheme();
  const [state,setState] = useState(null);
  const [error,setError] = useState('');
  const [busy,setBusy] = useState(false);
  const [kind,setKind] = useState('access');
  const [details,setDetails] = useState('');
  const online = isRemoteEnabled();
  const load = useCallback(async () => {
    const [policy,records,history,devices] = await Promise.all(
      ['/privacy/consents','/privacy/requests','/privacy/access-history','/auth/sessions'].map(path=>apiRequest(path, {bypassCache:true})));
    return {...policy,...records,...history,...devices};
  },[]);
  const execute = useCallback(async (operation) => {
    setBusy(true);
    setError('');
    try {
      if (operation) await operation();
      setState(await load());
    } catch (e) {
      setError(e.statusCode===403 ? 'This choice requires an eligible adult profile.' : 'Could not confirm the current state. Refresh to check before trying again.');
    } finally { setBusy(false); }
  },[load]);
  useEffect(() => {
    let active = true;
    if (online) load().then(result => {
      if (active) setState(result);
    }).catch(() => {
      if (active) setError('Unable to load. Refresh to try again.');
    });
    return () => { active = false; };
  }, [online, load]);
  const submit = () => execute(async ()=>{
    await apiRequest('/privacy/requests',{method:'POST',body:JSON.stringify({kind,details})});
    setDetails('');
  });
  const gap = {gap:12};
  return <SafeAreaView style={{flex:1,backgroundColor:COLORS.background}}>
    <AppHeader title="Privacy" onBack={()=>navigation.goBack()} />
    <ScrollView contentContainerStyle={{padding:18,gap:16,paddingBottom:56}}>
      {!online && <Card><Text style={TYPOGRAPHY.body}>Local demo. Sign in to your online account to review sharing choices or submit a privacy request. Nothing has been submitted.</Text></Card>}
      {!!error && <Text accessibilityRole="alert" style={TYPOGRAPHY.body}>{error}</Text>}
      {online && <SecondaryButton title={busy?'Updating…':'Refresh'} disabled={busy} onPress={()=>execute()} />}
      {online && state && <>
        <Card style={gap}>
          <Text style={TYPOGRAPHY.h2}>How we use your information</Text>
          <Text style={TYPOGRAPHY.body}>{state.description}</Text>
          <Text style={TYPOGRAPHY.body}>{state.rights}</Text>
          {!!state.contact && <Text selectable style={TYPOGRAPHY.body}>{state.contact}</Text>}
        </Card>
        <Text style={TYPOGRAPHY.h2}>Optional sharing</Text>
        <Text style={TYPOGRAPHY.body}>Leave these off to keep Medmini processing local to HealthMate and your donor profile hidden. Avoid sending identifying or medical details to online providers.</Text>
        {state.choices.map(c=><Card key={c.purpose} style={gap}>
          <Text style={TYPOGRAPHY.h3}>{c.label}</Text>
          <Text style={TYPOGRAPHY.body}>{c.data} · {c.recipient || 'Online provider unavailable'}</Text>
          {c.needsRenewal && <Text style={TYPOGRAPHY.caption}>Sharing paused after a policy change. Turn off and review before enabling again.</Text>}
          <Switch accessibilityLabel={c.label} value={c.granted} disabled={busy || (!c.granted && !c.recipient)}
            onValueChange={granted=>execute(()=>apiRequest('/privacy/consents/'+c.purpose,{method:'PUT',body:JSON.stringify({granted,version:c.version,notice:c.notice})}))}/>
        </Card>)}
        <Card style={gap}>
          <Text style={TYPOGRAPHY.h2}>Make a request</Text>
          <Text style={TYPOGRAPHY.body}>The privacy team reviews requests. The grievance response period is up to {state.grievanceDays} days. Do not include passwords, codes or identity documents.</Text>
          <ScrollView horizontal contentContainerStyle={{gap:8}}>{Object.entries(kinds).map(([id,name])=><SecondaryButton key={id} title={name} onPress={()=>setKind(id)} />)}</ScrollView>
          <CustomInput label={kinds[kind]} multiline value={details} onChangeText={setDetails} maxLength={1500}/>
          <SecondaryButton title="Send request" disabled={busy || details.trim().length<3} onPress={submit} />
          {state.verifications?.map(v=><View key={v.id}>
            <Text selectable style={TYPOGRAPHY.body}>{kinds[v.kind]} · {v.id} · Expires {new Date(v.expires).toLocaleDateString()}</Text>
            <SecondaryButton title="Withdraw verification" disabled={busy} onPress={()=>execute(()=>apiRequest('/privacy/authorities/'+v.id,{method:'DELETE'}))}/>
          </View>)}
          {state.requests.map(r=><View key={r.id}><Text style={TYPOGRAPHY.h3}>{kinds[r.kind]} · {r.status}</Text>
            <Text selectable style={TYPOGRAPHY.caption}>{r.id}</Text>

            {!!r.response && <Text style={TYPOGRAPHY.body}>{r.response}</Text>}</View>)}
        </Card>
        <Card style={gap}>
          <Text style={TYPOGRAPHY.h2}>Active sessions</Text>
          {state.sessions.map(s=><View key={s.id}><Text style={TYPOGRAPHY.body}>{s.current?'This session':'Other session'} · {new Date(s.created).toLocaleString()}</Text>
            {!s.current && <SecondaryButton title="Sign out this session" disabled={busy} onPress={()=>execute(()=>apiRequest('/auth/sessions/'+s.id,{method:'DELETE'}))}/>}</View>)}
        </Card>
        <Card style={gap}><Text style={TYPOGRAPHY.h2}>Recent privacy activity</Text>
          {state.events.map((item,index)=><Text key={index} style={TYPOGRAPHY.body}>{new Date(item.time).toLocaleString()} · {item.action} · {item.purpose} {item.recipient}</Text>)}
        </Card>
      </>}
    </ScrollView>
  </SafeAreaView>;
}
