import { defaults, compose, scene } from './director.js';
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

export function createRuntime({ctx,analyze,render,clearTrial}) {
    let active=null;
    function current(t){
        if(!t || active!==t || t.controller.signal.aborted)return false;
        const now=ctx();
        return t.room===room(now) && t.actor===now.characterId && t.api===now.mainApi && settingsFor(now).enabled;
    }
    function reset(){
        active?.controller.abort();
        active=null;
        ctx().setExtensionPrompt(ID,'',0,0,false);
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
        const draft=compose({...t,actor:t.speaker,lore});
        ctx().setExtensionPrompt(ID,draft.prompt,t.location.position,t.location.depth,false);
        t.view={...draft,lore,profile:t.profile,note:t.note,location:t.location.label,
            delivery:'등록 완료 · 조립 결과 미확인'};
        render(t.view);
    }
    async function intercept(chat,_size,_abort,type) {
        reset();
        const c=ctx(),settings=settingsFor(c);
        if(!settings.enabled || !c.getCurrentChatId() || !triggers.has(type))return;
        clearTrial();
        const t=active={settings,type,rows:scene(chat),actor:c.characterId,speaker:c.name2||'',
            room:room(c),api:c.mainApi,controller:new AbortController(),location:placement(c),
            profile:profileFor(c,type),note:'기본'};
        try{
            const result=await analyze({rows:t.rows,actor:t.speaker},settings,t.controller,t.profile);
            if(!current(t))return;
            Object.assign(t,result);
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
        for(const k of ['GENERATION_ENDED','GENERATION_STOPPED','MESSAGE_SWIPED','MESSAGE_EDITED',
            'MESSAGE_DELETED','MESSAGE_SWIPE_DELETED','CHAT_CHANGED','PRESET_CHANGED','OAI_PRESET_CHANGED_AFTER'])on(k,reset);
    }
    return {intercept,reset,bind,busy:()=>!!active};
}
