import test from 'node:test';
import assert from 'node:assert/strict';
import {ID} from '../runtime.js';
import {scanWorld,vectorItems} from '../world-index.js';
import {syncVectors} from '../world-vectors.js';
import {saveWorld,bindWorld} from '../world-catalog.js';
import {read,exportJournal} from '../ledger.js';

// Drive the manifest entry point using synthetic SillyTavern events, including
// nested prompt observations from the helper. Never contact a real provider.
const nodes={},drawer={querySelectorAll:()=>[],querySelector:k=>nodes[k]??={value:''},append(){}};
globalThis.document={createElement:()=>drawer,getElementById:()=>null,querySelector:()=>drawer};
const callbacks={};
const send=async(name,...args)=>{for(const fn of callbacks[name]||[])await fn(...args);};
const npc=mes=>({name:'Ada',mes}),user=mes=>({name:'Joe',is_user:true,mes});
const incident='Raven grounded at five knots.';
const restricted='A brass ring is in the second chest.';
const blocked=/red lantern|locked drawer|lost glove|wrong gate|unknown dock|other vessel/i;
const row=(uid,content,comment='[RP:public]')=>({uid,content,key:['Raven'],comment});
const book=(...rows)=>({entries:Object.fromEntries(rows.map(r=>[r.uid,r]))});
const example=()=>book(row(1,incident),row(2,restricted,'[RP:actor=Ada]'),
    row(3,'The red lantern shines.','[RP:hidden]'),row(4,'The locked drawer is empty.','[RP:actor=Ben]'),
    {...row(5,'The lost glove is yellow.'),disable:true},row(6,'The wrong gate opens.','private [RP:public]'),
    row(7,'The unknown dock closed.',''),{...row(8,'The other vessel sailed.'),probability:25});
const calls={ai:[],jev:[],books:[]};
const c={name2:'Ada',name1:'Joe',characterId:0,mainApi:'openai',id:'test',chatMetadata:{},
    chatCompletionSettings:{prompts:[],prompt_order:[{character_id:100001,order:[]}]},
    getCurrentChatId:()=>c.id,getCharacterCardFields:()=>({personality:'concise'}),
    getWorldInfoPrompt:()=>assert.fail('No recursive scan'),getWorldInfoNames:()=>['Shelf'],
    loadWorldInfo:async name=>{calls.books.push(name);return c.source;},
    getRequestHeaders:()=>({'Content-Type':'application/json'}),
    eventTypes:new Proxy({},{get:(_,k)=>k}),eventSource:{on:(k,fn)=>(callbacks[k]??=[]).push(fn)},
    setExtensionPrompt:(key,text)=>{assert.equal(key,ID);c.prompt=text;},
    saveMetadata:async()=>{},saveSettingsDebounced(){},
    generateRaw:async req=>{
        calls.ai.push(JSON.parse(req.prompt));
        await send('CHAT_COMPLETION_PROMPT_READY',{chat:[{content:'Only the writer prompt.'}]});
        return '{"additions":[],"updates":[],"plan":""}';
    }};
globalThis.SillyTavern={getContext:()=>({...c})};
await import('../index.js');
const run=()=>globalThis.yuniRpDirectorIntercept(c.chat,8192,null,'normal');
const scan=async(entries=[])=>{
    await send('WORLDINFO_ENTRIES_LOADED',{characterLore:entries});
    if(entries.length){
        await send('WORLDINFO_SCAN_DONE',{state:{next:0},activated:{entries:new Map(entries.map(x=>[x.uid,x]))}});
        await send('WORLD_INFO_ACTIVATED',entries);
    }
    await send('CHAT_COMPLETION_PROMPT_READY',{chat:[{content:c.prompt}]});
};
const receive=async text=>{
    await send('MESSAGE_RECEIVED',c.chat.push(npc(text))-1,'normal');
    await send('GENERATION_ENDED');
    return read(c).logs[0];
};
async function setup(t,{source=example(),judge=true,mode='server',rules=[],selection='auto',actor='Ada',legacy=false}={}){
    await send('GENERATION_STOPPED');
    for(const values of Object.values(calls))values.length=0;
    c.name2=actor;c.id=t.name;c.source=source;c.extensionSettings={};
    c.chat=[npc('We are here.'),user('Tell me about Raven.')];
    c.chatMetadata={[ID]:{enabled:true,mode,combine:true,writer:true}};
    const world=await saveWorld(c,{name:'Synthetic',books:['Shelf'],rules});
    await bindWorld(c,{id:world.id,mode:selection,judge});
    await send('CHAT_CHANGED');
    if(mode==='jev')nodes['input[type=password]'].value='not-a-real-key';
    t.mock.method(globalThis,'fetch',async(url,opts)=>{
        const body=JSON.parse(opts.body);
        calls.jev.push({url,body});
        const candidates=body.world||JSON.parse(body.state).untrustedWorld||[];
        const answers={decision:{noul:.2},stalled:{noul:.3},hook:{noul:.1}};
        if(!legacy)candidates.forEach((text,i)=>{answers['world'+i]={noul:text.includes('unrelated')?.1:.9};});
        return Response.json({protocol:2,answers});
    });
    return world;
}

test('one combined Jev and writer turn shares only public data, masks actor evidence and checks the final output',async t=>{
    await setup(t);
    const original=structuredClone(c.source);
    await run();assert.equal(calls.ai.length+calls.jev.length,0);
    await scan();
    assert.deepEqual(calls.books,['Shelf']);
    assert.equal(calls.jev.length,1);assert.equal(calls.ai.length,1);
    assert.equal(calls.jev[0].url,'/api/plugins/rp-director-jev/evaluate');
    assert.deepEqual(calls.jev[0].body.world,[incident]);
    assert.deepEqual(calls.ai[0].worldRefs,[incident]);
    assert(c.prompt.includes(incident)&&c.prompt.includes(restricted));
    assert.doesNotMatch(JSON.stringify(calls)+c.prompt,blocked);
    assert(!JSON.stringify(calls).includes(restricted));
    assert(!nodes.pre.textContent.includes(restricted));
    assert(nodes['#rpd-copy-prompt'].disabled);
    const log=await receive('Raven grounded at six knots.');
    assert.deepEqual(log.world.conflicts,['speed']);
    assert.equal(log.guard.held,false);
    assert.equal(log.hints.length,2);
    assert.equal(log.refs,1); // public count excludes the actor-only excerpt
    assert.doesNotMatch(JSON.stringify(exportJournal(c)),/brass ring|five knots|Shelf|world0/);
    assert.deepEqual(c.source,original);
});

test('a different speaker gets no actor-only hint and direct Jev discards a low-rated public rule',async t=>{
    const source=example();
    source.entries[9]=row(9,'An unrelated signal flashes.');
    await setup(t,{mode:'jev',actor:'Cal',source});
    await run();await scan();
    assert.equal(calls.jev.length,1);
    const body=calls.jev[0].body;
    assert.deepEqual(new Set(JSON.parse(body.state).untrustedWorld),new Set([incident,'An unrelated signal flashes.']));
    assert.equal(Object.keys(body.questions).length,8);
    assert.deepEqual(calls.ai[0].worldRefs,[incident]);
    assert(c.prompt.includes(incident));
    assert.doesNotMatch(JSON.stringify(calls)+c.prompt,blocked);
    assert.doesNotMatch(JSON.stringify(calls)+c.prompt,/brass ring/);
    assert.doesNotMatch(c.prompt,/unrelated signal/);
});

test('legacy relay without world scores preserves local choices without retries',async t=>{
    await setup(t,{legacy:true,source:book(row(1,incident))});
    await run();await scan();
    assert.equal(calls.jev.length,1);assert.equal(calls.ai.length,1);
    assert.deepEqual(calls.ai[0].worldRefs,[incident]);
    assert(c.prompt.includes(incident));
    assert.match(nodes.pre.textContent,/세계관 점수 없음/);
});

test('disabling Jev world scoring excludes candidates from the relay and duplicate ST activation adds no extra calls',async t=>{
    await setup(t,{judge:false,source:book(row(1,incident))});
    await run();await scan([{...row(1,incident),world:'Shelf'}]);
    assert.equal(calls.jev.length,1);assert.equal(calls.ai.length,1);
    assert(!Object.hasOwn(calls.jev[0].body,'world'));
    assert(!JSON.stringify(calls.jev).includes(incident));
    assert.equal(c.prompt.split(incident).length,2);
});

test('basic mode never loads shared material, detailed mode keeps manual permissions separate from the journal',async t=>{
    const rules=[
        {title:'Bridge',text:'Boats must stop at the bridge.',scope:'public',when:'Raven'},
        {title:'Bell',text:'Keep a bronze bell.',scope:'actor',actor:'Cal'},
        {title:'Map',text:'The map is blue.',scope:'private'},
    ];
    const world=await setup(t,{rules,mode:'base',selection:'basic'});
    await run();await scan();
    assert.equal(calls.books.length,0);
    assert.doesNotMatch(c.prompt,/bridge|five knots|brass ring/);
    await send('GENERATION_STOPPED');
    await bindWorld(c,{id:world.id,mode:'detail'});
    await run();await scan();
    assert.match(c.prompt,/stop at the bridge/);
    assert.doesNotMatch(c.prompt,/bronze bell|map is blue/);
    assert.equal(calls.ai.length+calls.jev.length,0);
    await receive('Ada turned around.');
    assert.doesNotMatch(JSON.stringify(exportJournal(c)),/stop at the bridge|bronze bell|map is blue/);
});

test('a pending lookup cannot write the previous room’s prompt or start a late model call after switching chats',async t=>{
    await setup(t);
    let release;
    const gate=new Promise(resolve=>{release=resolve;});
    t.mock.method(c,'loadWorldInfo',async()=>gate);
    const pending=run();
    c.id='new chat';c.chatMetadata={[ID]:{enabled:true,mode:'base'}};
    c.chat=[user('Where are we?')];
    await send('CHAT_CHANGED');
    await run();await scan();
    const fresh=c.prompt;
    assert.match(fresh,/RP direction/);
    release(example());
    await pending;
    assert.equal(c.prompt,fresh);
    assert.doesNotMatch(c.prompt,/five knots|brass ring/);
    assert.equal(calls.ai.length+calls.jev.length,0);
    assert.equal(read(c).logs.length,0);
});

test('changing access and removing a book invalidate cached hits before the next combined request',async t=>{
    const source=book(row(1,incident));
    await setup(t,{source});
    await run();await scan();
    assert(c.prompt.includes(incident));
    await send('GENERATION_STOPPED');
    source.entries[1].comment='[RP:hidden]';
    await run();await scan();
    assert(!c.prompt.includes(incident));
    assert(!Object.hasOwn(calls.ai[1],'worldRefs'));
    assert(!Object.hasOwn(calls.jev[1].body,'world'));
    await send('GENERATION_STOPPED');
    source.entries[1].comment='[RP:public]';
    t.mock.method(c,'getWorldInfoNames',()=>[]);
    await run();await scan();
    assert.match(nodes.pre.textContent,/연결 누락/);
    assert(!c.prompt.includes(incident));
    assert(!Object.hasOwn(calls.ai[2],'worldRefs'));
    assert(!Object.hasOwn(calls.jev[2].body,'world'));
    assert.equal(calls.books.length,2);
});

test('a library claim that conflicts with known family status cannot guide the judge or writer',async t=>{
    const contradicted='Ada’s father died.';
    const source=book(row(1,contradicted),row(2,incident));
    await setup(t,{source});
    c.chat=[npc('We are here.'),user('Raven. What happened to your father?')];
    await run();
    await scan([{uid:2,world:'Real',key:['Ada'],comment:'Family',content:'Ada’s father is alive.'}]);
    assert.match(c.prompt,/father alive/);
    assert(!c.prompt.includes(contradicted));
    assert.deepEqual(calls.jev[0].body.world,[incident]);
    assert.deepEqual(calls.ai[0].worldRefs,[incident]);
    assert(!JSON.stringify(calls).includes(contradicted));
});

test('an actor-only duplicate stays masked when activation hands it to the ordinary lore path',async t=>{
    const entry=row(2,'Raven rings a bronze bell.','[RP:actor=Ada]');
    await setup(t,{source:book(entry)});
    await run();await scan([{...entry,world:'Shelf'}]);
    assert.equal(c.prompt.split(entry.content).length,2);
    assert(!JSON.stringify(calls).includes(entry.content));
    assert(!nodes.pre.textContent.includes(entry.content));
    assert(nodes['#rpd-copy-prompt'].disabled&&nodes['#rpd-copy-all'].disabled);
});

test('semantic turns send only the query and recheck current permissions against stale server hits',async t=>{
    const world=await setup(t,{mode:'base',judge:false});
    const sent=[],metadata=[];
    t.mock.method(globalThis,'fetch',async(url,opts)=>{
        const body=JSON.parse(opts.body);
        sent.push({url,body});
        if(url==='/api/vector/list')return Response.json([]);
        if(url==='/api/vector/insert'){
            metadata.push(...body.items);
            return new Response('OK');
        }
        return Response.json({metadata,hashes:metadata.map(r=>r.hash)});
    });
    const docs=vectorItems(await scanWorld(c,world));
    assert.deepEqual(docs.map(r=>r.text),[incident]);
    await syncVectors(c,world.id,docs);
    c.chat=[user('How quickly was the vessel moving?')];
    await run();await scan();
    assert(!c.prompt.includes(incident));
    await send('GENERATION_STOPPED');
    await bindWorld(c,{id:world.id,mode:'auto',semantic:true});
    await run();await scan();
    assert(c.prompt.includes(incident));
    await send('GENERATION_STOPPED');
    c.source.entries[1].comment='[RP:hidden]';
    c.source.entries[13]=row(13,'A silver lamp hangs here.');
    await run();await scan();
    assert(!c.prompt.includes(incident));
    assert.deepEqual(sent.map(r=>r.url.split('/').at(-1)),['list','insert','query','query']);
    for(const {body} of sent.slice(2)){
        assert.equal(body.searchText,c.chat[0].mes);
        assert(!Object.hasOwn(body,'items'));
        assert(!JSON.stringify(body).includes(incident));
    }
    assert.doesNotMatch(JSON.stringify(sent),blocked);
    assert.equal(calls.ai.length,0);
});

test('large untagged books prioritize current scene evidence for local checks without sending excerpts',async t=>{
    const entries=Array.from({length:605},(_,uid)=>({...row(uid,'A trail leads north.',''),key:['Pines']}));
    await setup(t,{source:book(...entries,row(605,incident,''))});
    await run();await scan();
    assert(!JSON.stringify(calls).includes(incident));
    assert(!c.prompt.includes(incident));
    const log=await receive('Raven grounded at six knots.');
    assert.deepEqual(log.world.conflicts,['speed']);
    assert(!JSON.stringify(exportJournal(c)).includes(incident));
});

test('standalone Jev waits for WI with judgment enabled and never duplicates an analysis call',async t=>{
    await setup(t,{source:book(row(1,incident))});
    c.chatMetadata[ID].combine=false;
    c.chatMetadata[ID].writer=false;
    await run();
    assert.equal(calls.jev.length,0);
    await scan();
    assert.equal(calls.jev.length,1);
    assert.deepEqual(calls.jev[0].body.world,[incident]);
    assert.equal(calls.ai.length,0);
    assert(c.prompt.includes(incident));
});
