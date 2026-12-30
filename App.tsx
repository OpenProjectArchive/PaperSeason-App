import { useEffect, useMemo, useRef, useState } from 'react';
import { ActivityIndicator, AppState, BackHandler, FlatList, Linking, Modal, Platform, Pressable, ScrollView, Switch, Text, TextInput, View } from 'react-native';
import { SafeAreaProvider, SafeAreaView } from 'react-native-safe-area-context';
import { StatusBar } from 'expo-status-bar';
import { labels } from './src/data';
import { archiveYears, daysAway, eventLabel, eventTime, filterEvents, formatDate, hasDate, isPast, planReminders, toCalendar, type EventType, type Language, type Period, type ResearchEvent, type VenueKind } from './src/lib/model';
import { requestReminderPermission, shareCalendar, supportsReminders, syncReminders } from './src/lib/device';
import { usePreferences } from './src/lib/usePreferences';
import { useDataset } from './src/lib/useDataset';
import { s, colors } from './src/styles';
import { OriginalWorkspace } from './src/components/OriginalWorkspace';
import { LinearGradient } from 'expo-linear-gradient';

type Tab = 'schedule' | 'saved' | 'settings';
const t = (lang: Language, ko: string, en: string) => lang === 'ko' ? ko : en;
function Button({ title, onPress, secondary = false, disabled = false }: { title: string; onPress: () => void; secondary?: boolean; disabled?: boolean }) {
  return <Pressable accessibilityRole="button" accessibilityState={{ disabled }} disabled={disabled} onPress={onPress} style={({ pressed }) => [s.button, secondary && s.secondaryButton, disabled && s.disabled, pressed && s.pressed]}>
    <Text style={[s.buttonText, secondary && s.secondaryButtonText]}>{title}</Text></Pressable>;
}
function Chip({ title, selected, onPress }: { title: string; selected: boolean; onPress: () => void }) {
  return <Pressable accessibilityRole="button" accessibilityState={{ selected }} onPress={onPress} style={({pressed})=>[s.chip, selected && s.chipSelected, pressed && s.pressed]}><Text style={[s.chipText, selected && s.chipTextSelected]}>{title}</Text></Pressable>;
}
function PaperSeason() {
  const { preferences: prefs, ready, loadError, saveError, load, update, toggleSaved, retrySave } = usePreferences();
  const lang=prefs.lang;
  const {data,state:refreshState,refresh}=useDataset(),{events,lastUpdated}=data;
  const [tab,setTab]=useState<'schedule'|'settings'>('schedule');
  const [selected,setSelected]=useState<ResearchEvent|null>(null),[now,setNow]=useState(Date.now());
  const [notice,setNotice]=useState(''),[notificationStatus,setNotificationStatus]=useState(''),[busy,setBusy]=useState(false),[reminderRetry,setReminderRetry]=useState(0);
  const reminderQueue=useRef(Promise.resolve()),reminderSignature=useRef('');
  useEffect(()=>{
    const timer=setInterval(()=>setNow(Date.now()),60000);
    const subscription=AppState.addEventListener('change',value=>{if(value==='active'){setNow(Date.now());reminderSignature.current='';setReminderRetry(n=>n+1);}});
    return()=>{clearInterval(timer);subscription.remove();};
  },[]);
  useEffect(()=>{
    if(Platform.OS!=='android')return;
    const subscription=BackHandler.addEventListener('hardwareBackPress',()=>{if(selected){setSelected(null);return true;}if(tab!=='schedule'){setTab('schedule');return true;}return false;});
    return()=>subscription.remove();
  },[selected,tab]);
  useEffect(()=>{
    if(!ready||!supportsReminders)return;
    const planned=prefs.reminders?planReminders(events,prefs.saved,prefs.reminderDays,lang,labels,now):[];
    const signature=JSON.stringify({enabled:prefs.reminders,planned});
    if(signature===reminderSignature.current)return;
    let active=true;
    const timer=setTimeout(()=>{
      reminderQueue.current=reminderQueue.current.then(async()=>{
        if(!active)return;
        const count=await syncReminders(planned);
        if(active){reminderSignature.current=signature;setNotificationStatus(prefs.reminders?t(lang,`${count}개 알림 예약됨`,`${count} reminders scheduled`):t(lang,'알림 꺼짐','Reminders off'));}
      }).catch(error=>{if(active)setNotificationStatus(error instanceof Error&&error.message==='notification-permission'?t(lang,'휴대폰 설정에서 알림을 허용해 주세요.','Allow notifications in your phone settings.'):t(lang,'알림 예약에 실패했습니다. 알림·알람 설정을 확인한 뒤 다시 시도해 주세요.','Could not schedule reminders. Check notification and alarm settings, then retry.'));});
    },250);
    return()=>{active=false;clearTimeout(timer);};
  },[ready,events,prefs.reminders,prefs.saved,prefs.reminderDays,lang,now,reminderRetry]);
  const openSource=async(url:string)=>{try{if(!/^https?:\/\//.test(url))throw Error('invalid-url');await Linking.openURL(url);}catch{setNotice(t(lang,'공식 출처를 열지 못했습니다. 다시 시도해 주세요.','Could not open the official source. Please try again.'));}};
  const exportDate=async(event:ResearchEvent)=>{setBusy(true);try{await shareCalendar(toCalendar(event,lang,labels),event.id);}catch{setNotice(t(lang,'일정을 공유하지 못했습니다. 다시 시도해 주세요.','Could not share the calendar event. Please try again.'));}finally{setBusy(false);}};
  const toggleReminders=async()=>{
    setBusy(true);
    try{
      if(!prefs.reminders){if(!await requestReminderPermission()){setNotificationStatus(t(lang,'알림 권한이 필요합니다. 휴대폰 설정에서 허용해 주세요.','Allow notifications in your phone settings.'));return;}update({reminders:true});}
      else{reminderQueue.current=reminderQueue.current.then(async()=>{await syncReminders([]);});await reminderQueue.current;update({reminders:false});}
    }catch{reminderQueue.current=Promise.resolve();setNotificationStatus(t(lang,'알림 설정을 변경하지 못했습니다. 다시 시도해 주세요.','Could not change reminders. Please try again.'));}
    finally{setBusy(false);}
  };
  if(!ready)return <SafeAreaView style={s.loadingScreen}>{loadError?<><Text style={s.emptyTitle}>저장된 설정을 읽지 못했어요.</Text><Text style={s.bodyText}>데이터를 삭제하지 않았습니다. 다시 읽기를 눌러 주세요.</Text><Button title="다시 읽기" onPress={()=>void load()}/></>:<><ActivityIndicator color={colors.ink}/><Text style={s.bodyText}>Paper Season</Text></>}</SafeAreaView>;

  return <SafeAreaView style={s.app} edges={['top','left','right','bottom']}><LinearGradient pointerEvents="none" colors={['#E5D8F1','#F7EAF2','#FAF4F9','#ECE3F5']} start={{x:0,y:0}} end={{x:1,y:1}} style={{position:'absolute',top:0,right:0,bottom:0,left:0}}/><StatusBar style="dark"/>
    <View style={s.header}><View style={s.brand}><View style={s.brandMark}><Text style={s.brandLetter}>P</Text></View><Text style={s.brandName}>Paper Season</Text></View><View style={{flexDirection:'row',alignItems:'center',gap:8}}><View style={{flexDirection:'row',padding:4,borderRadius:23,borderWidth:1,borderColor:'#FFFFFFB3',backgroundColor:'#FFFFFF70'}}>{(['ko','en'] as const).map(value=><Pressable key={value} accessibilityRole="button" accessibilityState={{selected:lang===value}} onPress={()=>update({lang:value})} style={{paddingHorizontal:10,paddingVertical:7,borderRadius:18,backgroundColor:lang===value?'white':'transparent'}}><Text style={{fontSize:12,color:'#506B8D'}}>{value==='ko'?'한국어':'EN'}</Text></Pressable>)}</View><Pressable accessibilityRole="button" accessibilityLabel={tab==='settings'?t(lang,'일정으로 돌아가기','Back to schedule'):t(lang,'앱 설정','App settings')} onPress={()=>setTab(tab==='settings'?'schedule':'settings')} style={{padding:7,minHeight:38,justifyContent:'center'}}><Text style={{fontSize:17,color:'#5E7190'}}>{tab==='settings'?'←':'⚙'}</Text></Pressable></View></View>
    {(saveError||!!notice)&&<View style={s.notice} accessibilityLiveRegion="polite"><Text style={s.noticeText}>{saveError?t(lang,'저장하지 못한 변경사항이 있어요.','Some changes could not be saved.'):notice}</Text><Pressable accessibilityRole="button" onPress={saveError?retrySave:()=>setNotice('')} hitSlop={8}><Text style={s.noticeAction}>{saveError?t(lang,'다시 저장','Retry'):t(lang,'닫기','Dismiss')}</Text></Pressable></View>}
    {tab==='schedule'&&<OriginalWorkspace data={data} lang={lang} saved={prefs.saved} now={now} onSave={toggleSaved} onOpen={setSelected} onSource={url=>void openSource(url)} onExport={event=>void exportDate(event)}/>}
    {tab==='settings'&&<ScrollView contentContainerStyle={s.listContent}><View style={s.pageIntro}><Text style={s.pageTitle}>{t(lang,'설정','Settings')}</Text><Text style={s.bodyText}>{t(lang,'마감을 챙기는 나만의 방식.','Keep track of deadlines your way.')}</Text></View>
      <View style={s.settingsCard}><Text style={s.sectionTitle}>{t(lang,'마감 알림','Deadline reminders')}</Text><Text style={s.bodyText}>{t(lang,'관심 학회의 시각이 공개된 일정만 미리 알려드려요.','Reminders for saved venues with published clock times.')}</Text><View style={s.chipRow}>{([1,3,7] as const).map(days=><Chip key={days} title={t(lang,`${days}일 전`,`${days} days before`)} selected={prefs.reminderDays===days} onPress={()=>{if(!busy)update({reminderDays:days});}}/>)}</View>
        <Button disabled={busy||!supportsReminders} title={busy?t(lang,'변경 중…','Updating…'):prefs.reminders?t(lang,'마감 알림 끄기','Turn off reminders'):t(lang,'마감 알림 켜기','Enable reminders')} onPress={()=>void toggleReminders()}/>
        <Text style={s.statusText} accessibilityLiveRegion="polite">{!supportsReminders?t(lang,'알림은 설치된 휴대폰 앱에서 사용할 수 있어요.','Reminders are available in the installed phone app.'):notificationStatus||t(lang,'알림은 직접 켰을 때만 예약합니다.','Reminders are scheduled only after you enable them.')}</Text>
        {!!notificationStatus&&<View style={s.detailActions}><Button secondary title={t(lang,'다시 확인','Retry')} onPress={()=>{reminderSignature.current='';setReminderRetry(n=>n+1);}}/>{Platform.OS!=='web'&&<Button secondary title={t(lang,'휴대폰 설정','Phone settings')} onPress={()=>{void Linking.openSettings().catch(()=>setNotice(t(lang,'휴대폰 설정을 열지 못했습니다.','Could not open phone settings.')));}}/>}</View>}
        <Text style={s.caption}>{t(lang,'가까운 알림을 최대 60개 예약합니다. 앱을 열면 다시 계산해요. 날짜만 공개되거나 공식 날짜가 충돌하는 일정은 제외합니다. 절전·집중 모드 등에 따라 늦어질 수 있어요.','Up to 60 upcoming reminders, refreshed when you open the app. Date-only or conflicting dates are excluded. Device power and focus settings may delay delivery.')}</Text></View>
      <View style={s.settingsCard}><Text style={s.sectionTitle}>{t(lang,'언어','Language')}</Text><View style={s.chipRow}><Chip title="한국어" selected={lang==='ko'} onPress={()=>update({lang:'ko'})}/><Chip title="English" selected={lang==='en'} onPress={()=>update({lang:'en'})}/></View></View>
      <View style={s.settingsCard}><Text style={s.sectionTitle}>{t(lang,'일정과 데이터','Schedules & data')}</Text><Text style={s.bodyText}>{t(lang,'앱을 열면 최신 일정을 자동으로 받아옵니다. 인터넷이 없으면 마지막으로 받은 일정을 보여드려요.','The latest schedules download when you open the app. Offline, you see the last ones received.')}</Text><Text style={s.caption}>{t(lang,'자료 확인: ','Data checked: ')}{lastUpdated.slice(0,10)}</Text><Text style={s.statusText} accessibilityLiveRegion="polite">{refreshState==='checking'?t(lang,'새 일정을 확인하고 있어요…','Checking for new schedules…'):refreshState==='updated'?t(lang,'최신 일정으로 갱신했어요.','Updated to the latest schedules.'):refreshState==='offline'?t(lang,'연결하지 못해 마지막으로 받은 일정을 보여드려요.','Could not connect; showing the last schedules received.'):refreshState==='current'?t(lang,'이미 최신 일정이에요.','Already up to date.'):''}</Text><Button secondary disabled={refreshState==='checking'} title={t(lang,'지금 일정 갱신','Refresh schedules now')} onPress={()=>void refresh()}/><Text style={s.bodyText}>{t(lang,'관심 학회와 설정은 이 기기에 저장됩니다. 앱을 삭제하면 지워지며, 웹사이트와 동기화되지 않아요.','Saved venues and settings stay on this device. Uninstalling removes them. They do not sync with the website.')}</Text><Button secondary title={t(lang,'최신 웹 일정 확인','View current web schedules')} onPress={()=>void openSource('https://openprojectarchive.github.io/PaperSeason-Web/')}/></View><Text style={s.listFootnote}>Paper Season · 0.2.0</Text></ScrollView>}
    <Modal visible={!!selected} animationType="slide" presentationStyle="pageSheet" onRequestClose={()=>setSelected(null)}><SafeAreaView style={s.modalScreen}>{selected&&<>
      <View style={s.modalHeader}><Text style={s.caption}>{t(lang,'학회 일정','Venue schedule')}</Text><Button secondary title={t(lang,'닫기','Close')} onPress={()=>setSelected(null)}/></View><ScrollView contentContainerStyle={s.modalContent}>
        <Text style={s.pageTitle}>{selected.venue.name} <Text style={s.venueYear}>{selected.venue.year}</Text></Text><Text style={s.bodyText}>{selected.venue.fullName||selected.venue.location}</Text><View style={s.detailFocus}><Text style={s.phaseText}>{eventLabel(selected,lang,labels)}</Text><Text style={s.detailDate}>{formatDate(selected,lang).date}</Text><Text style={s.bodyText}>{formatDate(selected,lang).detail}</Text>{!!selected.conflicting_dates?.length&&<Text style={s.warningText}>{t(lang,'공식 안내별 날짜가 다릅니다. 제출 전에 출처를 확인하세요.','Official dates differ. Check the source before submitting.')}</Text>}</View>
        <View style={s.detailActions}><Button title={prefs.saved.includes(selected.venue.id)?t(lang,'★ 관심 학회 저장됨','★ Venue saved'):t(lang,'☆ 관심 학회 저장','☆ Save venue')} onPress={()=>toggleSaved(selected.venue.id)}/><Button secondary disabled={!hasDate(selected)||busy} title={t(lang,'캘린더에 저장·공유','Save or share date')} onPress={()=>void exportDate(selected)}/><Button secondary title={t(lang,'공식 출처 열기','Open official source')} onPress={()=>void openSource(selected.source||selected.venue.source)}/></View>
        <Text style={s.journeyTitle}>{t(lang,'전체 투고 일정','Full submission journey')}</Text>{events.filter(e=>e.venue.id===selected.venue.id).sort((a,b)=>eventTime(a)-eventTime(b)).map(event=><Pressable key={event.id} accessibilityRole="button" onPress={()=>setSelected(event)} style={[s.journeyRow,event.id===selected.id&&s.journeySelected]}><View style={s.journeyDot}/><View style={s.journeyBody}><Text style={s.journeyLabel}>{eventLabel(event,lang,labels)}</Text><Text style={s.dateDetail}>{formatDate(event,lang).date}</Text><Text style={s.caption}>{isPast(event,now)?t(lang,'종료','Past'):t(lang,'예정','Upcoming')}</Text></View></Pressable>)}
      </ScrollView></>}</SafeAreaView></Modal>
  </SafeAreaView>;
}
export default function App(){return <SafeAreaProvider><PaperSeason/></SafeAreaProvider>;}
