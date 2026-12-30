import {test} from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import {medminiDestination as match, navigateMedmini, navigationScreens} from '../src/services/medminiNavigation.js';
import {patientTabs} from '../src/services/medminiGuides.js';

test('Medmini navigation destinations are registered patient screens',()=>{
  const routes = ['App','Tab'].map(n=>fs.readFileSync(new URL('../src/navigation/'+n+'Navigator.js',import.meta.url),'utf8')).join('');
  for (const name of navigationScreens) assert.ok(routes.includes('name="'+name+'"'),name);
  for(const q of ['open BloodDesk','StockPortal','open doctor dashboard','delete my medicines','do not open pharmacy','open pharmacy and send money','I have chest pain','take my medicine','What is my blood pressure?','call ambulance now']) assert.equal(match(q),null,q);
});

test('Medmini matches voice transcripts and routes tabs and stack views separately',()=>{
  const calls=[];
  const nav={isReady:()=>true,navigate:(...args)=>calls.push(args)};
  for (const [q,r] of [['Hey Medmini, show me my appointments.','Appointments'],['అంబులెన్స్','LifeTransport'],['open blood request','BloodRequest'],['फार्मेसी खोलो','Pharmacy'],['go to newborn screening','NewbornScreening'],['open my medical ID','EmergencyCard'],['show me my lab reports','Diagnostics']]){
    const target=match(q);
    assert.equal(target?.route,r,q);
    assert.ok(navigateMedmini(nav,target,patientTabs));
  }
  assert.deepEqual(calls[0],['MainTabs',{screen:'Appointments',params:{initialSection:'myAppointments'}}]);
  assert.deepEqual(calls.at(-1),['Diagnostics',{initialTab:'track'}]);
  assert.equal(navigateMedmini(nav,{route:'Login'},patientTabs),false);
});
