import test from 'node:test';
import assert from 'node:assert/strict';
import {inspectPreset} from '../preset.js';
import {selectLore} from '../lore.js';
import {createRuntime,ID} from '../runtime.js';

test('only enabled, ordered prompts for this generation contribute; edits replace cached rules',()=>{
    const prompts=[
        {identifier:'main',content:'3인칭, 상태창. 사용자 대행 금지. 전개 속도는 천천히.'},
        {identifier:'extra',content:'Detailed prose. Avoid repetition.',injection_trigger:['continue']},
        {identifier:'off',content:'Proactive NPCs.'},
        {identifier:'unused',content:'Proactive NPCs.'},
        {identifier:'special',content:'Detailed prose.',marker:true}
    ];
    const settings={prompts,preset_settings_openai:'A',prompt_order:[{character_id:100001,order:
        ['main','extra','off','special'].map(identifier=>({identifier,enabled:identifier!=='off'}))}]};
    const ctx={mainApi:'openai',chatCompletionSettings:settings}, backup=structuredClone(settings);
    const original=inspectPreset(ctx);
    assert.deepEqual(original.rules,{pace:true,detail:false,initiative:false,format:true,pov:true,agency:true,repetition:false});
    const cont=inspectPreset(ctx,'continue');
    assert(cont.rules.detail&&cont.rules.repetition);
    assert.deepEqual(settings,backup);
    prompts[0].content='Be proactive.';
    assert(inspectPreset(ctx).rules.initiative&&!inspectPreset(ctx).rules.pace);
    assert(!JSON.stringify(inspectPreset(ctx)).includes('Be proactive'));
    delete settings.prompt_order;
    const safe=inspectPreset(ctx).rules;
    assert(safe.detail&&safe.pace&&safe.initiative);
});
test('text placeholders and inactive prompts do not silence direction',()=>{
    const s={context:{story_string:'{{#if description}}{{description}}{{/if}} {{anchorAfter}}'},
        sysprompt:{enabled:false,content:'slow burn. Detailed prose.'}};
    const ctx={mainApi:'textgenerationwebui',powerUserSettings:s};
    assert(!inspectPreset(ctx).rules.detail&&!inspectPreset(ctx).rules.pace);
    s.sysprompt.enabled=true;
    assert(inspectPreset(ctx).rules.detail&&inspectPreset(ctx).rules.pace);
});
const item={world:'Lake',uid:1,comment:'shore [RP:public]',key:['lighthouse'],content:'The eastern shore is sandy.'};
const rows=[{text:'Can we land on the eastern shore?'}];
function extra(changes={},params={}){
    return selectLore({loaded:{chatLore:[{...item,...changes}]},rows,actor:'Ada',explore:true,...params});
}
test('missing keyword needs opt-in, strong recent evidence and explicit speaker allowance',()=>{
    assert.equal(extra().text,item.content);
    assert.equal(extra({}, {explore:false}).text,'');
    assert.equal(extra({}, {rows:[{text:'shore'}]}).text,'');
    assert.equal(extra({content:'동쪽 항구는 배가 많다.'},{rows:[{text:'동쪽 항구로 가자.'}]}).text,'동쪽 항구는 배가 많다.');
    for(const tag of ['','[RP:other]','[RP:hidden]','[RP:actor=Ann]','[RP:public][RP:hidden]','[RP:public][RP:actor=','[RP:actor=Ada']){
        assert.equal(extra({comment:tag}).text,'',tag);
    }
    assert.equal(extra({comment:'[RP:actor=BOB|ada]'}).text,item.content);
    for(const k of ['chatLore','characterLore','personaLore','globalLore']){
        assert.equal(extra({},{loaded:{[k]:[item]}}).text,item.content);
    }
});
test('restricted, complex, disabled or unsafe entries are excluded from extra search',()=>{
    for(const change of [{disable:true},{constant:true},{content:'{{user}} eastern shore'},
        {key:['/shore/']},{keysecondary:['x']},{probability:50},{group:'x'},{sticky:1},
        {position:4},{characterFilter:{names:['A']}},{triggers:['normal']},{vectorized:true}]){
        assert.equal(extra(change).text,'',JSON.stringify(change));
    }
});
test('active lore stays read-only, source marked, at most one short excerpt, hidden excluded',()=>{
    const input={activated:[{...item,comment:'a',content:'a'.repeat(600)+'. The eastern shore is sandy.'},
        {...item,uid:2,comment:'[RP:hidden]',content:'spoiler'}],rows:[{text:'lighthouse on eastern shore'}]};
    const before=structuredClone(input);
    const result=selectLore(input);
    assert.equal(result.text,item.content);
    assert.equal(result.sources.length,1);
    assert.match(result.sources[0],/활성/);
    assert.deepEqual(input,before);
    assert.equal(selectLore({...input,rows}).text,'');
});
test('ST lore callbacks refine one prompt without re-analyzing or affecting the next chat',async()=>{
    let calls=0,applied='';
    const state={characterId:2,name2:'Ada',chatMetadata:{[ID]:{enabled:true,explore:true}},
        getCurrentChatId:()=>1,setExtensionPrompt:(id,value)=>{applied=value;}};
    const events={},rt=createRuntime({ctx:()=>state,analyze:async()=>{calls++;return {};},render(){},clearTrial(){}});
    rt.bind((k,fn)=>events[k]=fn);
    await rt.intercept([{mes:rows[0].text,name:'Ada'}],1,null,'normal');
    events.WORLDINFO_ENTRIES_LOADED({characterLore:[item]});
    assert(applied.includes(item.content));
    events.WORLD_INFO_ACTIVATED([item]);
    assert.equal(applied.split(item.content).length,2);
    assert.equal(calls,1);
    events.CHAT_CHANGED();
    events.WORLD_INFO_ACTIVATED([item]);
    assert.equal(applied,'');
});
