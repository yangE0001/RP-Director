import {voiceFor} from './voice.js';
import {annotate} from './diagnostics.js';
import {read,snapshot,memoryFor,resultLog,editJournal} from './ledger.js';
import {studioSettings} from './studio-settings.js';
import {visible,prose} from './prose.js';
import { defaults, compose, scene, study, allowPlan } from './director.js';
import { inspectPreset } from './preset.js';
import { selectLore } from './lore.js';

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
    function current(t){
        if(!t || active!==t || t.controller.signal.aborted)return false;
        const now=ctx();
        return t.room===room(now) && t.actor===now.characterId && t.api===now.mainApi && settingsFor(now).enabled;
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
    function apply(t){
        if(!current(t)||t.sealed)return;
        let lore;
        if(t.loaded||t.activated){
            try {
                lore=selectLore({loaded:t.loaded,activated:t.activated||[],actor:t.speaker,
                    rows:t.rows,explore:t.settings.explore===true});
            }catch{lore={notes:['로어북 분석 오류 · 추가 참조 생략']};}
        }
        const args={...t,actor:t.speaker,lore};
        const draft=annotate(compose(args),args,allowPlan(args));
        const protectedTurn=Boolean(t.cueId || t.writer && (t.hasPrivate || t.writer?.additions?.some(r=>r.private) || t.writer?.updates?.length));
        t.sensitive=protectedTurn;
        ctx().setExtensionPrompt(ID,draft.prompt,t.location.position,t.location.depth,false);
        t.view={...draft,lore,profile:t.profile,note:t.note,location:t.location.label,
            study:t.study,scores:t.scores,duration:t.duration,sensitive:t.sensitive,actor:t.speaker,
            delivery:'등록 완료 · 조립 결과 미확인'};
        render(t.view);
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
            const input={actor:speaker,user:c.name1,rows:t.rows,settings};
            const {records=[],cueId:hasCue}=state?memoryFor(state,input):{};
            if(type==='continue'&&state)t.carry=state.records.filter(r=>r.at===state.at);
            t.hasPrivate=records.some(r=>r.private);
            const prev=state?.logs[0];
            // A goal can be assessed only against its own most recent, selected reply.
            if(prev?.goal && prev.actor===speaker && history.slice(prev.at).every(m=>m.is_user||!visible(m))){
                input.previousGoal=prev.goal;t.reviewKey=prev.key;
            }
            const result=await analyze({...input,study:t.study,type,records,hasCue},settings,t.controller,t.profile);
            if(!current(t))return;
            Object.assign(t,result);
            t.duration=Date.now()-start;
            if(state){
                const allow=allowPlan({...t,actor:speaker});
                const {memory,cueId,refs}=memoryFor(state,{...input,allow,updates:t.writer?.updates});
                t.refs=refs;
                t.memory=memory;t.cueId=cueId;
                if(cueId){
                    t.plan='';
                    if(t.writer?.updates?.some(u=>u.id===cueId)){
                        t.memory=memoryFor(state,{...input,allow:false,updates:t.writer?.updates}).memory;t.cueId=undefined;
                    }
                }
                
            }
            t.ready=true;
            apply(t);
        }catch{
            if(active===t){reset();render({note:'확장 처리 실패 · 이번 생성의 지시 생략'});}
        }
    }
    function observePrompt(value,dry){
        if(dry || !current(active) || !active.view || active.sealed)return;
        const t=active;
        if(typeof value!=='string')return;
        // Never retain, save or display the user's complete assembled request.
        const normalize=s=>s.replace(/\s+/g,' ').trim();
        const count=normalize(value).split(normalize(t.view.prompt)).length-1;
        t.view.delivery=count===1?'조립된 프롬프트에서 1회 확인':
            count===0?'조립 결과에서 일치 문구 미확인 · 변환 또는 누락 가능':'조립 결과에서 중복 감지';
        t.sealed=true;
        t.loaded=t.activated=null;
        render(t.view);
    }
    // Streaming may signal end before receipt. Clear the injection immediately;
    // keep only a short-lived ticket with exact room and input-prefix identity.
    async function receive(id,type){
        const t=active||late;
        if(!t?.ready||!store||t.received||type==='first_message'||t.cancelled)return;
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
        const state=read(c),info=voiceFor(c.chat,t.speaker,study(c.chat,t.speaker),state);
        await store.write(c,j=>{
            if(t.cancelled||room(ctx())!==t.room||snapshot(c.chat).key!==state.key)return;
            if(t.carry?.length&&t.prior&&m.mes.startsWith(t.prior)&&!j.logs.some(l=>l.key===state.key&&l.at===state.at)){
                for(const r of t.carry)editJournal(j,state,r);
                const ids=new Set(t.carry.map(r=>r.id));
                state.records=[...t.carry,...state.records.filter(r=>!ids.has(r.id))];
            }
            resultLog(j,state,t,info,text);
        });
        if(room(ctx())===t.room&&!t.cancelled)onResult(info,state.key,t.writer?.review);
    }
    function bind(on){
        on('WORLDINFO_ENTRIES_LOADED',loaded=>{
            if(!current(active)||!active.ready||active.sealed||active.didActivate||!active.settings.explore)return;
            active.loaded=loaded;
            apply(active);
        });
        on('WORLD_INFO_ACTIVATED',entries=>{
            if(!current(active)||!active.ready||active.sealed||!Array.isArray(entries))return;
            active.didActivate=true;
            active.activated=entries;
            apply(active);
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
