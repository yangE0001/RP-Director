// From the real manifest interceptor through storage and next-turn continuity.
// All ST objects and model replies are synthetic. No network or user data.
import {test} from 'node:test';
import assert from 'node:assert/strict';
import {read,exportJournal} from '../ledger.js';
import {ID} from '../runtime.js';
const nodes={},root={querySelectorAll:()=>[],querySelector:k=>nodes[k]??={value:''},append(){}};
globalThis.document={createElement:()=>root,getElementById:()=>null,querySelector:()=>root};
const callbacks={},calls=[];
const npc=mes=>({name:'Ada',mes}),human=mes=>({name:'Kai',mes,is_user:true});
const c={name2:'Ada',name1:'Kai',characterId:0,mainApi:'openai',
    chatMetadata:{[ID]:{enabled:true,mode:'helper',writer:true,genre:'추리'}},
    chatCompletionSettings:{prompts:[],prompt_order:[{character_id:100001,order:[]}]},
    chat:[npc('The tin case sat under the table.'),human('Check the case.')],
    getCurrentChatId:()=> 'case',getCharacterCardFields:()=>({personality:'quiet'}),
    eventTypes:new Proxy({},{get:(_,k)=>k}),eventSource:{on:(name,fn)=>(callbacks[name]??=[]).push(fn)},
    setExtensionPrompt:(key,text)=>{assert.equal(key,ID);c.injected=text;},
    saveMetadata:async()=>{},generateRaw:async req=>{calls.push(req);return JSON.stringify(c.reply);}};
globalThis.SillyTavern={getContext:()=>c};
const emit=async(event,...args)=>{for(const fn of callbacks[event])await fn(...args);};
await import('../index.js');
const run=()=>globalThis.yuniRpDirectorIntercept(c.chat,8192,null,'normal');
const hidden=/HIDDEN NAME|HIDDEN EXPLANATION/;
test('writer records the completed branch, offers only a cue, confirms its appearance and never exposes the backstage data',async()=>{
    c.reply={plan:'',additions:[
        {kind:'event',actor:'Ada',title:'상자',text:'탁자 아래의 양철 상자.',evidence:'tin case sat'},
        {kind:'clue',actor:'Ada',title:'HIDDEN NAME',text:'HIDDEN EXPLANATION',cue:'A narrow scratch on the latch.',evidence:'under the table'}]};
    await run();
    assert.equal(calls.length,1);
    assert.equal(read(c).records.length,0);
    assert.doesNotMatch(c.injected,hidden);
    assert(nodes['#rpd-copy-prompt'].disabled);
    await emit('GENERATION_ENDED');
    c.chat.push(npc('Ada turned the case over.'));
    await emit('MESSAGE_RECEIVED',2,'normal');
    const clue=read(c).records.find(r=>r.kind==='clue');
    assert(clue.private);assert.equal(read(c).records.length,2);
    c.chat.push(human('Check the latch.'));
    c.reply={plan:'',additions:[]};
    await run();
    assert.equal(calls.length,2);
    assert.doesNotMatch(calls[1].prompt,hidden);
    assert.doesNotMatch(c.injected,hidden);
    assert.match(c.injected,/narrow scratch/);
    assert(nodes['#rpd-copy-all'].disabled);
    assert.doesNotMatch(nodes.pre.textContent,/HIDDEN|narrow scratch/);
    c.chat.push(npc('There was a narrow scratch on the latch.'));
    await emit('MESSAGE_RECEIVED',4,'normal');
    await emit('GENERATION_ENDED');
    assert.equal(read(c).records.find(r=>r.id===clue.id).status,'open');
    c.chat.push(human('What else is here?'));
    c.reply={updates:[{id:clue.id,status:'shown',evidence:'a narrow scratch on the latch'}]};
    await run();
    assert.doesNotMatch(c.injected,/HIDDEN|narrow scratch/);
    c.chat.push(npc('Ada pointed at the corner.'));
    await emit('MESSAGE_RECEIVED',6,'normal');
    await emit('GENERATION_ENDED');
    const state=read(c);
    assert.equal(state.records.find(r=>r.id===clue.id).status,'shown');
    assert.equal(state.logs.length,3);
    assert.doesNotMatch(JSON.stringify(exportJournal(c).journal.logs),/HIDDEN|narrow scratch/);
    assert.equal(calls.length,3);
});
