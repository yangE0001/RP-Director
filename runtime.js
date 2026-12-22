import {flagged,inspectContinuity,inspectReply,screen} from './continuity.js';
import {voiceFor} from './voice.js';
import {annotate} from './diagnostics.js';
import {read,snapshot,memoryFor,resultLog,editJournal} from './ledger.js';
import {studioSettings} from './studio-settings.js';
import {visible,prose} from './prose.js';
import { defaults, compose, scene, study, allowPlan } from './director.js';
import { inspectPreset } from './preset.js';
import { selectLore } from './lore.js';
import {sceneWorld,chooseWorld} from './world-index.js';
import {binding} from './world-catalog.js';
import {prepareWorld} from './world-check.js';
import {familyDetails,timingsOf,worldSummary} from './observations.js';

export const ID='yuni_rp_director';
export const room=c=>JSON.stringify([c.groupId,c.getCurrentChatId()]);
export function settingsFor(c) {
    const s={...defaults,...c.chatMetadata?.[ID]};
    for(const k of ['enabled','explore','combine'])s[k]=s[k]===true;
    for(const [k,values] of Object.entries({
        mode:['base','helper','jev','server'],pace:['slow','normal','fast'],detail:['normal','brief','full']
    }))if(!values.includes(s[k]))s[k]=defaults[k];
    return s;
}
const triggers=new Set([undefined,'','normal','continue','regenerate','swipe','group_chat']);

export function profileFor(c,type){
    try {return inspectPreset(c,type);}
    catch {return {name:'판독 불가',rules:{pace:true,detail:true,initiative:true},notes:['프리셋 판독 실패 · 속도와 묘사 지시 보류']};}
}

// ST 1.19.1 extension_prompt_types: IN_PROMPT=0, IN_CHAT=1. A text
// template may omit the anchor completely. Never write to the preset.
export function placement(c){
    const story=c.powerUserSettings?.context?.story_string;
    return c.mainApi && c.mainApi!=='openai' && typeof story==='string' && !/anchorAfter/i.test(story)
        ? {position:1,depth:1,label:'채팅 깊이 1'}
        : {position:0,depth:0,label:'프롬프트'};
}

export function createRuntime({ctx,analyze,render,clearTrial,store,onResult=()=>{},consumeSkip=()=>false}) {
    let active=null, late=null, expiry;
    const textCaches=new WeakMap();
    const tick=()=>globalThis.performance?.now?.()??Date.now();
    function current(t){
        if(!t || active!==t || t.controller.signal.aborted)return false;
        const now=ctx();
        return t.room===room(now) && t.meta===now.chatMetadata && t.actor===now.characterId && t.api===now.mainApi && settingsFor(now).enabled;
    }
    function clearPrompt(){
        active?.controller.abort();
        active=null;
        ctx().setExtensionPrompt(ID,'',0,0,false);
    }
    function reset(){
        clearTimeout(expiry);late=null;
        clearPrompt();
    }
    function assess(t){
        const start=tick();
        t.originals=new Set();
        // New chat metadata gets its own cache. Entry objects, names and
        // source text are never used as persistent storage keys.
        if(t.meta&&typeof t.meta==='object'&&!textCaches.has(t.meta))textCaches.set(t.meta,new WeakMap());
        const input={onActive:e=>t.originals.add(e.content),loaded:t.loaded,activated:t.activated,actor:t.speaker,user:t.user,rows:t.rows,
            explore:t.settings.explore,card:t.card,textCache:textCaches.get(t.meta)};
        const {facts,guard,instruction,sensitive,error}=inspectContinuity(input);
        t.reviewWorld=null;t.worldError=false;
        if(t.activated?.length||t.library?.hits.length||t.library?.local?.length){
            try{t.reviewWorld=prepareWorld({...input,linked:[
                ...(t.library?.hits||[]).map(r=>({content:r.text})),...(t.library?.local||[]),
            ]});}
            catch{t.reviewWorld=null;t.worldError=true;}
        }
        t.loreMs=(t.loreMs||0)+tick()-start;
        t.privateGuard=sensitive;
        t.facts=facts;
        t.continuity=instruction;
        t.guard={...guard,overflow:!!t.overflow,shared:t.sent===instruction};
        t.checkError=error;
        return screen(facts,t.speaker,t.user);
    }
    // Re-evaluate optional suggestions as soon as ST supplies more evidence.
    // Recomputing this view never submits another model request.
    function apply(t,filter=assess(t)){
        if(!current(t)||t.sealed)return;
        let lore;
        if(t.loaded||t.activated){
            const start=tick();
            try {
                lore=selectLore({loaded:t.loaded,activated:t.activated||[],actor:t.speaker,
                    rows:t.rows,explore:t.settings.explore===true,recentHints:t.recentHints});
            }catch{lore={notes:['로어북 분석 오류 · 추가 참조 생략']};}
            t.loreMs+=tick()-start;
        }
        const state=filter.keepState(t.state);
        const screened=filter.proposals(t.result?.plan,t.result?.writer);
        t.guard.filtered=screened.filtered+(t.state?.records.length||0)-(state?.records.length||0);
        t.plan=screened.plan;
        t.writer=screened.writer;
        if(state){
            const options={...t.input,allow:allowPlan({...t,actor:t.speaker}),updates:t.writer?.updates};
            let m=memoryFor(state,options);
            if(m.cueId){
                t.plan='';
                if(t.writer?.updates?.some(u=>u.id===m.cueId))m=memoryFor(state,{...options,allow:false});
            }
            t.memory=m.memory;t.cueId=m.cueId;t.refs=m.refs;
        }
        const worldRefs=chooseWorld(t.library,t.scores?.world,lore?.text).filter(r=>!filter.suspect(r.text));
        const args={...t,actor:t.speaker,lore,worldText:worldRefs.map(r=>r.text).join('\n')};
        const draft=annotate(compose(args),args,allowPlan(args));
        if(lore?.notes?.includes('최근 중복 발췌 생략'))draft.notes.push('최근 중복 발췌 생략');
        if(t.worldError)draft.notes.push('세계 설정 대조 불가');
        t.hints=draft.notes.includes('설정 참조')?lore?.hintIds:undefined;
        if(t.library){
            const added=draft.notes.includes('세계관 참조')?worldRefs:[];
            if(added.length){
                t.hints=[...(t.hints||[]),...added.map(r=>r.key)];
                draft.refs+=added.filter(r=>r.access==='public').length;
            }
            draft.notes.push(...t.library.notes);
            if(t.library.judge.length&&['jev','server'].includes(t.settings.mode)&&!t.scores?.world&&t.result)
                draft.notes.push('세계관 점수 없음 · 로컬 선별');
            draft.library={count:t.library.count||0,candidates:t.library.hits.length,used:added.length,
                sources:added.filter(r=>r.access==='public').map(r=>r.source)};
        }
        if(t.checkError)draft.notes.push('가족 설정 판독 실패 · 일반 보호만 적용');
        if(t.memory&&!draft.notes.includes('서사 기록 참조')){
            draft.refs=Math.max(0,draft.refs-(t.refs||0));
            t.cueId=undefined;
        }
        const protectedTurn=Boolean(lore?.notes?.includes('화자 허용 확인') || worldRefs.some(r=>r.access==='actor') || t.privateGuard || t.cueId || t.writer && (t.hasPrivate || t.writer?.additions?.some(r=>r.private) || t.writer?.updates?.length));
        t.sensitive=protectedTurn;
        t.duration=Math.max(0,Date.now()-t.start);
        ctx().setExtensionPrompt(ID,draft.prompt,t.location.position,t.location.depth,false);
        t.view={...draft,lore,guard:t.guard,profile:t.profile,note:t.note,location:t.location.label,
            timings:timingsOf({...t.timings,lore:t.loreMs}),familyDetails:familyDetails(t.facts,t.settings),
            study:t.study,scores:t.scores,duration:t.duration,sensitive:t.sensitive,actor:t.speaker,
            delivery:'등록 완료 · 조립 결과 미확인'};
        render(t.view);
    }
    async function analyzeTurn(t,filter){
        if(!current(t)||t.analyzing||t.result||t.sealed)return;
        t.waiting=false;
        t.analyzing=true;
        try{
            filter??=assess(t);
            const input=t.input,state=filter.keepState(t.state);
            const {records=[],cueId:hasCue}=state?memoryFor(state,input):{};
            t.hasPrivate=records.some(r=>r.private);
            if(filter.suspect(input.previousGoal)){
                delete input.previousGoal;
                t.reviewKey=undefined;
            }
            // Writer evidence is taken from the last NPC replies, not from
            // the pending generation. Exclude suspect replies on the next
            // turn as well, including legacy hallucinations and clipped text.
            const helperRows=t.rows.filter((r,i)=>r.role==='user'||
                !(t.quarantined.has(i)||((!r.name||r.name===t.speaker)&&filter.suspect(r.text))));
            if(t.library){
                t.library.hits=t.library.hits.filter(r=>!filter.suspect(r.text));
                t.library.judge=t.library.judge.filter(r=>t.library.hits.includes(r));
            }
            const library=t.library&&{hits:t.library.hits,judge:t.library.judge};
            const result=await analyze({...input,study:t.study,type:t.type,records,hasCue,helperRows,library,
                continuity:t.continuity},t.settings,t.controller,t.profile);
            if(!current(t))return;
            t.result=result||{};
            Object.assign(t,result);
            if(result?.shared)t.sent=t.continuity;
            t.guard.shared=!!result?.shared;
            t.ready=true;
            apply(t,filter);
        }catch{
            if(active===t){reset();render({note:'확장 처리 실패 · 이번 생성의 지시 생략'});}
        }finally{t.analyzing=false;}
    }
    async function intercept(chat,_size,_abort,type) {
        reset();
        const c=ctx(),settings=studioSettings(settingsFor(c));
        if(!settings.enabled || !c.getCurrentChatId() || !triggers.has(type))return;
        clearTrial();
        if(consumeSkip(c)){render({note:'이번 생성은 연출 생략'});return;}
        const raw=Array.isArray(c.chat)?c.chat:chat;
        const history=type==='swipe' && raw===c.chat?raw.slice(0,-1):raw;
        const speaker=c.name2||'', info=study(history,speaker);
        if(info.oocOnly){render({note:'OOC 전용 입력 · 판독과 주입 생략'});return;}
        const start=Date.now();
        const prefix=type==='continue'?history.slice(0,-1):history;
        const t=active={settings,type,rows:scene(history),actor:c.characterId,speaker,
            study:info,position:snapshot(prefix),meta:c.chatMetadata,prior:history.at(-1)?.mes,
            room:room(c),api:c.mainApi,controller:new AbortController(),location:placement(c),
            profile:profileFor(c,type),note:'기본'};
        try{
            let state;
            try{state=read(c,history);}catch{store?.report('기록을 읽지 못해 이번에는 대화만 분석해.');}
            t.study=voiceFor(history,speaker,info,state);
            t.previousScores=state?.logs.find(l=>l.actor===speaker)?.scores;
            t.recentHints=state?.logs.filter(l=>l.actor===speaker&&state.at-l.at<=6)
                .slice(0,2).flatMap(l=>Array.isArray(l.hints)?l.hints.slice(0,4):[])||[];
            t.start=start;t.user=c.name1;t.state=state;
            t.input={actor:speaker,user:c.name1,rows:t.rows,settings};
            try{t.card=c.getCharacterCardFields?.()||{};}catch{t.card={};}
            if(type==='continue'&&state)t.carry=state.records.filter(r=>r.at===state.at);
            t.quarantined=new Set();
            for(const l of state?.logs||[]){
                if(!flagged(l.guard)||l.at>history.length||l.at<history.length-40)continue;
                const row=scene([history[l.at-1]])[0];
                if(!row)continue;
                t.rows.forEach((r,i)=>{if(r.role==='character'&&r.name===row.name&&r.text===row.text)t.quarantined.add(i);});
            }
            const prev=state?.logs[0];
            if(prev?.goal&&!flagged(prev.guard)&&prev.actor===speaker&&history.slice(prev.at).every(m=>m.is_user||!visible(m))){
                t.input.previousGoal=prev.goal;t.reviewKey=prev.key;
            }
            if(binding(c).mode!=='basic'){
                const began=tick();
                t.library=await sceneWorld(c,{...t.input,recentHints:t.recentHints},t.controller.signal);
                if(!current(t))return;
                t.loreMs=tick()-began;
            }
            // ST 1.19.1 executes the interceptor before its awaited WI scan.
            // Delay writer and opted-in world judgment until WI evidence arrives. Register a local
            // fallback now in case another extension cancels the scan.
            const events=c.eventTypes;
            if((settings.mode==='helper'||(settings.combine||t.library?.judge.length)&&['server','jev'].includes(settings.mode))&&
                typeof c.getWorldInfoPrompt==='function'&&events?.WORLDINFO_ENTRIES_LOADED&&
                events.WORLDINFO_SCAN_DONE&&events.WORLD_INFO_ACTIVATED){
                t.waiting=t.ready=true;
                t.calls='로어북 판독 대기 · 미완료 시 로컬 보호';
                apply(t);
                return;
            }
            await analyzeTurn(t);
        }catch{
            if(active===t){reset();render({note:'확장 처리 실패 · 이번 생성의 지시 생략'});}
        }
    }
    function observePrompt(value,dry){
        if(dry || !current(active) || !active.view || active.sealed || active.analyzing)return;
        const t=active;
        if(typeof value!=='string')return;
        // Never retain, save or display the user's complete assembled request.
        const normalize=s=>s.replace(/\s+/g,' ').trim();
        const assembled=normalize(value);
        const count=assembled.split(normalize(t.view.prompt)).length-1;
        t.guard.delivery=assembled.includes(normalize(t.continuity))?'seen':'missing';
        // Match the complete activated text outside our own injection.
        // A transformed or truncated record is not proof of absence.
        if(t.originals?.size){
            const outside=assembled.split(normalize(t.view.prompt)).join(' ');
            for(const original of t.originals){
                const needle=normalize(original);
                if(needle.length<12)continue;
                t.guard.originalChecked++;
                if(outside.includes(needle))t.guard.originalFound++;
            }
        }
        t.originals=null;
        t.view.delivery=count===1?'조립된 프롬프트에서 1회 확인':
            count===0?'조립 결과에서 일치 문구 미확인 · 변환 또는 누락 가능':'조립 결과에서 중복 감지';
        if(!count)t.hints=undefined;
        t.sealed=true;
        t.library=t.loaded=t.activated=t.card=t.state=t.result=null;
        render(t.view);
    }
    // Streaming may signal end before receipt. Clear the injection immediately;
    // keep only a short-lived ticket with exact room and input-prefix identity.
    async function receive(id,type){
        const t=active||late;
        if(!t?.ready||t.analyzing||!store||t.received||type==='first_message'||t.cancelled)return;
        const c=ctx(),idx=Number(id),m=c.chat?.[idx];
        if(!Number.isInteger(idx)||idx!==t.position.at||idx!==c.chat.length-1||
           room(c)!==t.room||t.meta!==c.chatMetadata||!settingsFor(c).enabled||
           !visible(m)||m.is_user||m.extra?.ooc_chat||c.streamingProcessor?.isStopped||
           c.streamingProcessor?.abortController?.signal?.aborted||
           (c.groupId!=null&&m.name&&t.speaker&&m.name!==t.speaker)||
           snapshot(c.chat.slice(0,idx)).key!==t.position.key||
           (t.type==='continue'&&m.mes===t.prior))return;
        const text=prose(m.mes);
        if(!text||/^(?:\.{1,3}|…)$/.test(text))return;
        t.received=true;
        const start=tick();
        const verdict=inspectReply(text,t.facts,t.speaker,t.user);
        if(t.reviewWorld){
            try{t.view.world=worldSummary(t.reviewWorld(text));}
            catch{t.view.notes.push('세계 설정 대조 불가');}
            t.reviewWorld=null;
        }
        t.view.timings=timingsOf({...t.view.timings,reply:tick()-start});
        t.guard={...t.guard,...verdict,held:flagged(verdict)};
        t.view.guard=t.guard;
        const state=read(c),info=voiceFor(c.chat,t.speaker,study(c.chat,t.speaker),state);
        try{
            await store.write(c,j=>{
                if(t.cancelled||room(ctx())!==t.room||snapshot(c.chat).key!==state.key)return;
                if(t.carry?.length&&t.prior&&m.mes.startsWith(t.prior)&&!j.logs.some(l=>l.key===state.key&&l.at===state.at)){
                    for(const r of t.carry)editJournal(j,state,r);
                    const ids=new Set(t.carry.map(r=>r.id));
                    state.records=[...t.carry,...state.records.filter(r=>!ids.has(r.id))];
                }
                resultLog(j,state,t,info,text);
            });
        }finally{
            // Display the check even if metadata storage failed, but never
            // attach an older receipt to a later view of the same room.
            const now=ctx();
            if((active===t||late===t)&&!t.cancelled&&now.chatMetadata===t.meta&&room(now)===t.room&&
                snapshot(now.chat).key===state.key)onResult(info,state.key,t.guard.held?undefined:t.writer?.review,t.guard,
                    {world:t.view.world,timings:t.view.timings,notes:t.view.notes});
        }
    }
    function bind(on){
        const listening=t=>current(t)&&t.ready&&!t.sealed&&!t.received&&!t.analyzing;
        on('WORLDINFO_ENTRIES_LOADED',loaded=>{
            const t=active;
            if(!listening(t)||t.didActivate)return;
            if(t.settings.explore)t.loaded=loaded;
            if(t.waiting){
                // No entries means ST returns without emitting a scan event.
                if(!['chatLore','characterLore','personaLore','globalLore'].some(k=>loaded?.[k]?.length))
                    return analyzeTurn(t);
            }else if(t.settings.explore)apply(t);
        });
        on('WORLDINFO_SCAN_DONE',data=>{
            const t=active;
            if(!listening(t)||t.didActivate)return;
            if(data?.budget?.overflowed)t.overflow=t.guard.overflow=true;
            // Recursive passes are not final. ST emits ACTIVATED separately
            // only for nonempty results. Never run a second scan ourselves.
            if(t.waiting&&data?.state?.next===0&&!data.activated?.entries?.size)return analyzeTurn(t);
        });
        on('WORLD_INFO_ACTIVATED',entries=>{
            const t=active;
            if(!listening(t)||!Array.isArray(entries))return;
            t.didActivate=true;
            t.activated=entries;
            if(t.waiting)return analyzeTurn(t);
            apply(t);
        });
        on('CHAT_COMPLETION_PROMPT_READY',data=>{
            if(!active?.view||!Array.isArray(data?.chat))return;
            const body=data.chat.map(m=>typeof m?.content==='string'?m.content:
                Array.isArray(m?.content)?m.content.map(x=>x?.text||'').join(' '):'').join('\n');
            observePrompt(body,data.dryRun);
        });
        on('GENERATE_AFTER_COMBINE_PROMPTS',data=>{
            if(active?.api!=='openai')observePrompt(data?.prompt,data?.dryRun);
        });
        on('MESSAGE_RECEIVED',(id,type)=>receive(id,type).catch(()=>store?.report('이번 출력의 기록 저장 실패')));
        on('GENERATION_ENDED',()=>{
            if(store&&active?.ready&&!active.received){
                late=active;
                clearTimeout(expiry);
                expiry=setTimeout(()=>{late=null;},10000);
                expiry?.unref?.();
            }
            clearPrompt();
        });
        on('GENERATION_STOPPED',()=>{if(active)active.cancelled=true;if(late)late.cancelled=true;reset();});
        for(const k of ['MESSAGE_SWIPED','MESSAGE_EDITED',
            'MESSAGE_DELETED','MESSAGE_SWIPE_DELETED','CHAT_CHANGED','PRESET_CHANGED','OAI_PRESET_CHANGED_AFTER'])on(k,reset);
    }
    return {intercept,reset,bind,busy:()=>!!active};
}
