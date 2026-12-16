import test from 'node:test';
import assert from 'node:assert/strict';
import {createRuntime, ID, placement, settingsFor} from '../runtime.js';

function fixture(analyze=async()=>({note:'test'})){
    const calls=[],views=[],events={};
    const state={id:'1',name2:'Ada',characterId:2,mainApi:'openai',
        chatMetadata:{[ID]:{enabled:true}},
        getCurrentChatId:()=>state.id,
        setExtensionPrompt:(...args)=>calls.push(args)};
    const rt=createRuntime({ctx:()=>state,analyze,render:v=>views.push(v),clearTrial(){}});
    rt.bind((k,f)=>{events[k]=f;});
    const run=(type='normal')=>rt.intercept([{name:'Ada',mes:'It is time.'}],8000,null,type);
    return {state,calls,views,events,rt,run};
}
test('old metadata stays intact; corrupt values never opt into provider or extra API use',()=>{
    const before={enabled:true,mode:'jev',pace:'slow',detail:'full'};
    const c={chatMetadata:{[ID]:Object.freeze(before)}};
    assert.deepEqual(settingsFor(c),{...before,combine:false,explore:false});
    c.chatMetadata[ID]={enabled:'on',mode:'other',combine:'false'};
    const s=settingsFor(c);
    assert(!s.enabled&&!s.combine&&s.mode==='base');
});
test('disabled, quiet and impersonate requests never analyze; turn cleanup removes prompts',async()=>{
    let n=0;
    const {state,calls,events,run,rt}=fixture(async()=>{n++;return {note:'ok'};});
    for(const t of ['quiet','impersonate','other'])await run(t);
    state.chatMetadata[ID].enabled=false;
    await run();
    assert.equal(n,0);
    state.chatMetadata[ID].enabled=true;
    for(const k of ['GENERATION_STOPPED','GENERATION_ENDED','MESSAGE_DELETED','MESSAGE_EDITED','MESSAGE_SWIPED','CHAT_CHANGED','PRESET_CHANGED']){
        await run('swipe');
        assert(calls.at(-1)[1].length>10);
        events[k]();assert.equal(calls.at(-1)[1],'');assert(!rt.busy());
    }
    assert.equal(n,7);
});
test('late response after chat change cannot overwrite the next reply',async()=>{
    let accept;
    let n=0;
    const {state,calls,events,run,views}=fixture(async()=>++n===1?new Promise(resolve=>accept=resolve):{note:'new'});
    const a=run();
    state.id='2';events.CHAT_CHANGED();
    await run('regenerate');
    const count=calls.length;
    accept({note:'old',plan:'leak'});await a;
    assert.equal(calls.length,count);
    assert.equal(views.at(-1).note,'new');
    assert(!calls.at(-1)[1].includes('leak'));
});
test('duplicate interceptors accept only the latest request',async()=>{
    let accept,n=0;
    const {run,views}=fixture(async()=>++n===1?new Promise(resolve=>accept=resolve):{note:'new'});
    const old=run();await run();
    accept({note:'old'});await old;
    assert.deepEqual(views.map(v=>v.note),['new']);
});
test('assembly verification distinguishes registered, found, duplicate and missing; no whole chat retention',async()=>{
    const {run,calls,views,events}=fixture();
    for(const [count,marker] of [[0,'미확인'],[1,'1회'],[2,'중복']]){
        await run();
        const p=calls.at(-1)[1];
        assert.equal(calls.at(-1)[4],false);
        events.CHAT_COMPLETION_PROMPT_READY({chat:[{content:'private text'}],dryRun:true});
        assert.match(views.at(-1).delivery,/등록 완료/);
        events.CHAT_COMPLETION_PROMPT_READY({chat:[{content:'private text'},...Array(count).fill({content:p})]});
        assert(views.at(-1).delivery.includes(marker));
        assert(!JSON.stringify(views).includes('private text'));
        const before=calls.length;
        events.WORLD_INFO_ACTIVATED([{key:['time'],content:'new item'}]);
        assert.equal(calls.length,before);
    }
});
test('text completion template without prompt anchor receives depth 1 and assembly check',async()=>{
    const {run,state,calls,views,events}=fixture();
    state.mainApi='textgenerationwebui';
    state.powerUserSettings={context:{story_string:'{{description}}'}};
    await run();
    assert.deepEqual(calls.at(-1).slice(2),[1,1,false]);
    events.GENERATE_AFTER_COMBINE_PROMPTS({prompt:calls.at(-1)[1]});
    assert.match(views.at(-1).delivery,/1회/);
    state.powerUserSettings.context.story_string+='{{anchorAfter}}';
    assert.equal(placement(state).position,0);
});
