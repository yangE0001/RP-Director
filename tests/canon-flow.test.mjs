// End-to-end simulated ST 1.19.1 event order. All examples are fictional.
// No browser credentials, external generation or actual user chats are used.
import {test} from 'node:test';
import assert from 'node:assert/strict';
import {ID,createRuntime} from '../runtime.js';
import {createStore,read,editJournal,snapshot,exportJournal,parseBackup} from '../ledger.js';
import {guardInstruction,screen} from '../continuity.js';
import {logDetail} from '../studio-panels.js';

const npc=mes=>({name:'아서',mes}),user=mes=>({name:'Elle',is_user:true,mes});
const entry={uid:1,world:'Example book',key:['Lady Irene'],comment:'시어머니',position:0,scanDepth:4,preventRecursion:true,
    probability:100,content:'Lady Irene Bell\nFull Name: Lady Irene Bell\nTitle: Dowager Duchess of West\nAge: 64\n'+
    'Collects lilacs.\n'.repeat(360)+'Her son, Arthur, studied botany.\nStatus: Alive'};
const claim='“저분께서는 돌아가신 제 어머니의 대모이십니다.”';
const reply='“저분께서는 제 어머니의 대모이십니다.”';
const events={},calls=[],notices=[];
const nodes={},drawer={querySelectorAll:()=>[],querySelector:k=>nodes[k]??={value:''},append(){}};
globalThis.document={createElement:()=>drawer,getElementById:()=>null,querySelector:()=>drawer};
globalThis.toastr={warning:t=>notices.push(t)};
const emit=async (k,...args)=>{for(const cb of events[k]||[])await cb(...args);};
const c={characterId:1,name2:'아서',name1:'Elle',mainApi:'openai',getCurrentChatId:()=>c.id,
    chatCompletionSettings:{prompts:[],prompt_order:[{character_id:100001,order:[]}]},
    getCharacterCardFields:()=>({description:'Full Name: Arthur Bell',personality:'courteous'}),
    getWorldInfoPrompt:()=>assert.fail('must not rescan books'),
    eventTypes:new Proxy({},{get:(_,k)=>k}),eventSource:{on:(k,fn)=>(events[k]??=[]).push(fn)},
    setExtensionPrompt:(k,t)=>{assert.equal(k,ID);c.prompt=t;},saveMetadata:async()=>{},
    generateRaw:async req=>{
        calls.push(JSON.parse(req.prompt));
        // The real generateRaw also emits prompt-ready hooks. Ignore them.
        await emit('CHAT_COMPLETION_PROMPT_READY',{chat:[{content:'Only the writer prompt.'}],dryRun:false});
        await emit('GENERATE_AFTER_COMBINE_PROMPTS',{prompt:'helper',dryRun:false});
        return JSON.stringify(c.reply);
    }};
globalThis.SillyTavern={getContext:()=>({...c})};
await import('../index.js');
const run=(type='normal')=>globalThis.yuniRpDirectorIntercept(c.chat,8192,null,type);
const load=(e=entry)=>emit('WORLDINFO_ENTRIES_LOADED',{characterLore:[e]});
const scanned=(next=0,items=[],overflowed=false)=>emit('WORLDINFO_SCAN_DONE',
    {state:{next},activated:{entries:new Map(items.map(e=>[e.uid,e]))},budget:{overflowed}});
const active=(e=entry)=>emit('WORLD_INFO_ACTIVATED',[e]);
const assemble=(original='')=>emit('CHAT_COMPLETION_PROMPT_READY',{chat:[{content:original},{content:c.prompt}]});
const receive=async text=>{
    const id=c.chat.push(npc(text))-1;
    await emit('MESSAGE_RECEIVED',id,'normal');
    await emit('GENERATION_ENDED');
    return read(c);
};
async function start(patch={}){
    await emit('GENERATION_STOPPED');
    calls.length=notices.length=0;
    c.chat=[npc('He closed the journal.'),user('어릴 때는요?')];
    c.id='case';c.mainApi='openai';
    c.chatMetadata={[ID]:{enabled:true,explore:true,mode:'helper',writer:true,...patch}};
    c.reply={plan:'',extra:{conflict:0},additions:[{kind:'event',actor:c.name2,title:'책',text:'일기장을 덮음.',evidence:'closed the journal'}]};
}
test('active facts reach one writer and the body, actual contradiction holds the batch, including next-turn evidence',async()=>{
    await start();
    await run();await load();await scanned(2,[entry]);await scanned(0,[entry]);
    assert.equal(calls.length,0);
    await active();await active();
    assert.equal(calls.length,1);
    assert.match(calls[0].continuity,/mother alive/);
    assert(c.prompt.includes(calls[0].continuity));
    assert.doesNotMatch(JSON.stringify(calls)+c.prompt,/Irene|lilacs|Example book/);
    await assemble(entry.content);
    const state=await receive(claim);
    assert.equal(state.records.length,0);
    const log=state.logs[0],g=log.guard;
    assert.equal(g.status,'conflict');assert(g.shared&&g.held);
    assert.equal(g.delivery,'seen');assert.equal(g.active,1);assert.equal(g.loaded,0);
    assert.equal(g.originalChecked,1);assert.equal(g.originalFound,1);
    assert.equal(notices.length,1);
    assert.match(logDetail(log),/원문과 일치 1 \/ 1건/);
    assert.doesNotMatch(JSON.stringify(state),/Irene|대모이십니다|lilacs|Example book|일기장을/);
    const copy=exportJournal(c);copy.journal=structuredClone(copy.journal);
    copy.journal.logs[0].guard.subject='NEVER EXPOSE';
    assert.deepEqual(parseBackup(JSON.stringify(copy),c).logs[0].guard,g);
    assert.equal(c.chat[2].mes,claim);
    c.chat.push(user('그래서요?'));await run();await load();await scanned(0,[entry]);await active();
    assert.equal(calls.length,2);assert(!JSON.stringify(calls[1]).includes('돌아가신'));
    await assemble();const after=await receive(reply);
    assert.equal(after.logs[0].guard.originalFound,0);
    assert.equal(after.logs[0].guard.status,'clear');
    assert.equal(after.records.length,1);
});
test('no activation: untagged profile, depth and recursion flag work with exploration. A downgrade to age alone never proves survival',async()=>{
    await start();
    const noLife={...entry,content:entry.content.replace('Status: Alive','')};
    await run();await load(noLife);await scanned(0,[],true);await scanned();
    assert.equal(calls.length,1);assert.match(calls[0].continuity,/mother status unconfirmed/);
    await assemble();
    const g=(await receive(claim)).logs[0].guard;
    assert.equal(g.status,'review');assert.equal(g.known,0);assert.equal(g.loaded,1);
    assert(g.held&&g.overflow&&g.shared);
});
test('opt out of inactive lookup, reject hidden sources, empty book fallback and real no-activation order',async()=>{
    for(const variant of ['off','empty','hidden']){
        await start({explore:variant!=='off'});
        await run();
        if(variant==='empty')await emit('WORLDINFO_ENTRIES_LOADED',{characterLore:[]});
        else if(variant==='off'){await load();await scanned();}
        else{
            const hidden={...entry,comment:'[RP:hidden]'};
            await load(hidden);await scanned(0,[hidden]);await active(hidden);
        }
        assert.equal(calls.length,1);
        assert.doesNotMatch(calls[0].continuity,/mother|alive/);
        assert.match(c.prompt,/Do not invent deaths/);
        await assemble();
        const state=await receive(reply);
        assert.equal(state.logs[0].guard.status,'unchecked');
        assert.equal(state.records.length,1);
    }
});
test('activated profile without exploration, preexisting automatic contradiction and false writer memory are excluded',async()=>{
    await start({explore:false});
    const store=createStore(()=>c);
    await store.write(c,j=>editJournal(j,snapshot(c.chat),{kind:'cast',actor:c.name2,source:'writer',title:'편지',text:'돌아가신 제 어머니의 편지.',status:'open'}));
    c.reply={plan:'Mourn his late mother.',additions:[{kind:'event',actor:c.name2,title:'어머니',text:'어머니가 돌아가셨다.',evidence:'closed the journal'}]};
    await run();await load();await scanned(0,[entry]);await active();
    assert.equal(calls[0].records.length,0);
    assert.doesNotMatch(c.prompt,/돌아가신|Mourn/);
    await assemble();const state=await receive(reply);
    assert.equal(state.records.length,1);
    assert.match(state.records[0].text,/편지/);
    assert(state.logs[0].guard.filtered>=2);
    assert.equal(state.logs[0].guard.active,1);
});
test('base path, prompt missing, duplicate receipt, swipe and text API are branch-local',async()=>{
    await start({mode:'base',writer:false});
    c.mainApi='textgenerationwebui';
    await run();await load();await active();
    await emit('GENERATE_AFTER_COMBINE_PROMPTS',{prompt:'unrelated'});
    await emit('GENERATION_ENDED');
    c.chat.push(npc(claim));await emit('MESSAGE_RECEIVED',2,'normal');await emit('MESSAGE_RECEIVED',2,'normal');
    const l=read(c).logs[0];
    assert.equal(l.guard.delivery,'missing');assert.equal(l.guard.status,'conflict');
    assert.equal(notices.length,1);
    await run('swipe');await load();await active();
    await emit('GENERATE_AFTER_COMBINE_PROMPTS',{prompt:c.prompt});
    c.chat[2]={...npc(reply),swipe_id:1};
    await emit('MESSAGE_RECEIVED',2,'swipe');await emit('GENERATION_ENDED');
    assert.equal(read(c).logs.length,1);
    assert.equal(read(c).logs[0].guard.status,'clear');assert.equal(calls.length,0);
    c.chat[2]=npc(claim);assert.equal(read(c).logs[0].guard.status,'conflict');
});
test('delayed writer cannot touch the next room, cancellation cannot trigger a paid call',async()=>{
    await start();await run();await load();await emit('GENERATION_STOPPED');await active();
    assert.equal(calls.length,0);
    let done,submissions=0;
    const state={...c,id:'x',getCurrentChatId:()=>state.id},ctx=()=>state,cb={};
    const rt=createRuntime({ctx,clearTrial(){},render(){},analyze:()=>new Promise(resolve=>{done=resolve;submissions++;})});
    rt.bind((k,fn)=>cb[k]=fn);
    await rt.intercept(state.chat,1000,null,'normal');
    const waiting=cb.WORLD_INFO_ACTIVATED([entry]);
    await cb.WORLD_INFO_ACTIVATED([entry]);
    assert.equal(submissions,1);
    state.id='y';cb.CHAT_CHANGED();
    done({plan:'OLD TURN'});await waiting;
    assert.equal(c.prompt,'');
});
test('projection rejects untrusted labels and blocks conflicting revisions independently',()=>{
    const fact={owner:'Ada',subject:'Ella',relation:'mother',status:'alive',explicit:true};
    const line=guardInstruction([fact,{relation:'bad label',status:'alive',explicit:true}]);
    assert.doesNotMatch(line,/Ada|Ella|bad label/);
    const a=screen([fact],'Ada','Kai');
    const result=a.proposals('His mother died.',{updates:[{evidence:'His mother died.'},{cue:'Turn the page.'}]});
    assert.equal(result.plan,'');assert.equal(result.writer.updates.length,1);assert.equal(result.filtered,2);
});

test('combined Jev and writer on the same turn keep disclosure narrow and submit each request once',async t=>{
    await start({mode:'server',combine:true,writer:true});
    c.chat[1].mes="그분이 그리워요. 어릴 때는요?";
    let jev=0;
    c.getRequestHeaders=()=>({});
    t.mock.method(globalThis,'fetch',async (url,opts)=>{
        assert.match(url,/rp-director-jev/);
        jev++;
        assert.doesNotMatch(opts.body,/Irene|lilacs|mother alive|continuity|Arthur Bell/);
        const values={stalled:.23,decision:.52,emotional:.67,repetition:.17,descriptive:.25,hook:.14};
        return Response.json({protocol:2,answers:Object.fromEntries(Object.entries(values).map(([k,noul])=>[k,{type:'noul',noul}]))});
    });
    await run();await load();await scanned(1,[entry]);await scanned(0,[entry]);await active();
    assert.equal(jev,1);assert.equal(calls.length,1);
    assert.equal(calls[0].signals?.decision,.52);
    assert.match(c.prompt,/mother alive/);
    assert.match(c.prompt,/unresolved feeling/);
    assert.match(c.prompt,/reversible/);
    await assemble(entry.content);
    const state=await receive(claim);
    assert(state.logs[0].guard.held);assert.equal(state.records.length,0);
    assert.equal(state.logs[0].extra.conflict,0);
    assert.equal(state.logs[0].guard.status,'conflict');
});
test('a contradictory update does not resolve an earlier record and edited messages drop stale warnings',async()=>{
    await start();
    const store=createStore(()=>c);
    await store.write(c,j=>editJournal(j,snapshot(c.chat),{id:'a',kind:'event',actor:c.name2,title:'노트',text:'일기장.',status:'open'}));
    c.reply={updates:[{id:'a',status:'resolved',evidence:'closed the journal'}]};
    await run();await load();await active();await assemble(entry.content);
    const state=await receive(claim);
    assert.equal(state.records[0].status,'open');
    c.chat[2].mes=reply;await emit('MESSAGE_EDITED',2);
    assert.equal(read(c).logs.length,0);assert.equal(read(c).records[0].status,'open');
});
test('malformed old guard fields never restore hidden data or fake delivery in v1 backups',async()=>{
    await start({mode:'base'});
    await run();await load();await active();await assemble();await receive(reply);
    const backup=structuredClone(exportJournal(c));
    backup.journal.logs[0].guard={raw:'KEEP OUT',status:'bad',known:Infinity,delivery:'bad',shared:'true',held:'true',reason:'private',active:-1};
    const g=parseBackup(JSON.stringify(backup),c).logs[0].guard;
    assert.equal(g.status,'unchecked');assert.equal(g.delivery,'unverified');assert.equal(g.active,0);
    assert(!g.held&&!g.shared&&!g.known);assert.doesNotMatch(JSON.stringify(g),/KEEP OUT|private/);
});
test('a failed save still warns once and rolls the journal back without changing the message',async t=>{
    await start({mode:'base',writer:false});
    t.mock.method(c,'saveMetadata',async()=>{throw Error('offline');});
    await run();await load();await active();await assemble();
    const state=await receive(claim);
    assert.equal(notices.length,1);
    assert.equal(state.logs.length,0);
    assert.equal(c.chat.at(-1).mes,claim);
    assert.match(nodes['#rpd-save'].textContent,/기록 저장 실패/);
});
