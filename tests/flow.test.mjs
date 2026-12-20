import test from 'node:test';
import assert from 'node:assert/strict';
import {createRuntime,ID} from '../runtime.js';
import {createStore,read,editJournal,snapshot} from '../ledger.js';
import {dashboardData} from '../studio.js';

const npc=(mes,swipe_id=0)=>({mes,name:'Ada',swipe_id});
const user=mes=>({is_user:true,name:'Lee',mes});
function fixture(){
    const c={chatMetadata:{[ID]:{enabled:true}},chat:[npc('A metal latch held the door.'),user('Will it open?')],
        getCurrentChatId:()=>c.id,id:'alpha',characterId:4,name1:'Lee',name2:'Ada',mainApi:'openai',
        chatCompletionSettings:{prompts:[],prompt_order:[{character_id:100001,order:[]}]},
        setExtensionPrompt:(_,t)=>c.prompt=t,saveMetadata:async()=>{}};
    const ctx=()=>c,store=createStore(ctx),events={};
    const rt=createRuntime({ctx,store,clearTrial(){},render:v=>c.view=v,
        analyze:async data=>{c.input=data;return c.result||{};}});
    rt.bind((k,cb)=>events[k]=cb);
    return {c,events,store,rt,run:async(type='normal')=>rt.intercept([...c.chat,{mes:'DO NOT FORWARD REASONING'}],1000,()=>{},type)};
}
test('stream end can precede message receipt; record once, raw reasoning excluded',async()=>{
    const {c,run,events}=fixture();
    await run();
    assert(!JSON.stringify(c.input).includes('DO NOT FORWARD'));
    events.CHAT_COMPLETION_PROMPT_READY({chat:[{content:c.prompt}]});
    events.GENERATION_ENDED();
    assert.equal(c.prompt,'');assert(!read(c).logs.length);
    c.chat.push(npc('Ada lifted the latch.'));
    await events.MESSAGE_RECEIVED(2,'normal');await events.MESSAGE_RECEIVED(2,'normal');
    const state=read(c);
    assert.equal(state.logs.length,1);
    assert.match(state.logs[0].delivery,/1회/);
    assert.equal(dashboardData(c).scenes.at(-1).turn,2);
});
test('cancellation, chat change, stale edit, streaming errors and new chat greetings do not persist',async()=>{
    for(const op of ['GENERATION_STOPPED','CHAT_CHANGED','edit','error','first_message','prefix']){
        const {c,run,events}=fixture();
        await run();
        events.GENERATION_ENDED();
        if(events[op])events[op]();
        if(op==='edit')c.chat[1].mes='Different';
        if(op==='error')c.streamingProcessor={isStopped:true};
        if(op==='prefix')c.chat.push(user('other'));
        c.chat.push(npc('unwanted'));
        await events.MESSAGE_RECEIVED(c.chat.length-1,op);
        assert.equal(read(c).logs.length,0,op);
    }
});
test('swipe and continue use correct source indices and discard the previous ending',async()=>{
    const {c,run,events}=fixture();
    c.chat.push(npc('OLD reply'));
    await run('swipe');
    assert(!JSON.stringify(c.input.rows).includes('OLD'));
    c.chat[2]=npc('New reply',1);
    await events.MESSAGE_RECEIVED(2,'swipe');
    assert.equal(read(c).logs.length,1);
    events.GENERATION_ENDED();
    await run('continue');
    c.chat[2].mes+=' continued.';
    await events.MESSAGE_RECEIVED(2,'appendFinal');
    assert.equal(read(c).logs.length,1);
    c.chat[2]=npc('OLD reply');
    assert.equal(read(c).logs.length,0);
});
test('private solution stays out, cue waits for a matching actor, no OOC-only provider call',async()=>{
    const {c,run,events,store}=fixture();
    await store.write(c,j=>editJournal(j,snapshot(c.chat),{title:'SECRET',text:'HIDDEN',kind:'clue',actor:'Ada',cue:'A metal latch',status:'open'}));
    c.chat.push(user('[OOC: where?]'));
    await run();assert.equal(c.input,undefined);assert(!c.prompt);
    c.chat.push(user('The latch?'));
    await run();assert(c.prompt.includes('A metal latch'));assert(!/SECRET|HIDDEN/.test(c.prompt));
    assert(c.view.sensitive);
    events.GENERATION_STOPPED();
    c.name2='Zoe';c.groupId='G';
    await run();assert(!c.prompt.includes('A metal latch'));
    c.chat.push(npc('Wrong member.'));
    await events.MESSAGE_RECEIVED(4,'group_chat');assert.equal(read(c).logs.length,0);
});
test('record creation is contingent on the real output',async()=>{
    const {c,run,events}=fixture();
    c.result={writer:{additions:[{kind:'event',actor:'Ada',title:'문',text:'문에 걸쇠가 있다.',status:'open'}]}};
    await run();
    assert(!read(c).records.length);
    c.chat.push(npc('Ada turned the handle.'));
    await events.MESSAGE_RECEIVED(2,'normal');
    assert.equal(read(c).records.length,1);
    c.chat.pop();assert(!read(c).records.length);
});
test('a true continuation retains a locked note but replacing the answer does not',async()=>{
    const {c,run,events,store}=fixture();
    c.chat.push(npc('A brass key'));
    await store.write(c,j=>editJournal(j,snapshot(c.chat),{kind:'event',title:'Key',text:'Brass key',locked:true,status:'open'}));
    await run('continue');
    c.chat[2].mes+=' lay there.';
    await events.MESSAGE_RECEIVED(2,'appendFinal');
    assert.equal(read(c).records[0].locked,true);
    c.chat[2].mes='Completely different';
    assert(!read(c).records.length);
});
