// Local simulations of generateRaw. No model, credentials or real-time waits.
import test from 'node:test';
import assert from 'node:assert/strict';
import {ID} from '../runtime.js';
import {read} from '../ledger.js';

const switchField={type:'checkbox',dataset:{setting:'enabled'}};
const nodes={},root={querySelectorAll:()=>[switchField],querySelector:k=>nodes[k]??={value:''},append(){}};
globalThis.document={createElement:()=>root,getElementById:()=>null,querySelector:()=>root};
const handlers={},requests=[];
const c={characterId:1,name1:'Lee',name2:'Pat',mainApi:'openai',room:'init',chatMetadata:{},
    chatCompletionSettings:{prompts:[],prompt_order:[{character_id:100001,order:[]}]},
    getCurrentChatId:()=>c.room,getCharacterCardFields:()=>({}),getRequestHeaders:()=>({}),saveMetadata:async()=>{},
    eventTypes:new Proxy({},{get:(_,k)=>k}),eventSource:{on:(name,fn)=>(handlers[name]??=[]).push(fn)},
    setExtensionPrompt:(_,s)=>{c.prompt=s;},
    generateRaw:req=>new Promise((resolve,reject)=>requests.push({req,resolve,reject}))};
globalThis.SillyTavern={getContext:()=>({...c})};
const emit=async(k,...args)=>{for(const fn of handlers[k]||[])await fn(...args);};
await import('../index.js');
const run=()=>globalThis.yuniRpDirectorIntercept(c.chat,8192,null,'normal');
const flush=()=>new Promise(resolve=>setImmediate(resolve));
const status=()=>nodes['#rpd-status'].textContent;
async function start(patch={}){
    c.room+='x';
    c.chatMetadata={[ID]:{enabled:true,mode:'helper',writer:true,...patch}};
    c.chat=[{name:'Pat',mes:'The key is on the desk.'},{name:'Lee',mes:'Pick it up.',is_user:true}];
    await emit('CHAT_CHANGED');
    requests.length=0;
}
const clock=t=>t.mock.timers.enable({apis:['Date','setTimeout'],now:50000});
async function finish(){
    await emit('CHAT_COMPLETION_PROMPT_READY',{chat:[{content:c.prompt}]});
    await emit('MESSAGE_RECEIVED',c.chat.push({name:'Pat',mes:'Pat took the key.'})-1,'normal');
    await emit('GENERATION_ENDED');
    return read(c).logs[0];
}
test('writer deadline honors the selected seconds, defaults to 18 and never retries',async t=>{
    clock(t);
    for(const [setting,seconds] of [[undefined,18],['0',18],['12',12],['30',30],['45',45]]){
        await start({writerTimeout:setting});
        let done=false;
        const turn=run().then(()=>{done=true;});
        await flush();
        assert.equal(requests.length,1);
        assert.doesNotMatch(requests[0].req.prompt,/writerTimeout/);
        t.mock.timers.tick(seconds*1000-1);await flush();
        assert(!done);
        t.mock.timers.tick(1);await flush();
        assert(done);await turn;
        assert.match(status(),/작가 · 응답 시간 초과/);
        assert(status().includes('('+seconds+'초)'));
        assert.match(c.prompt,/RP direction/);
        const original=c.prompt;
        t.mock.timers.tick(60000);await flush();assert.equal(requests.length,1);
        requests[0].resolve('Discarded response.');await flush();
        assert.equal(c.prompt,original);
        await emit('GENERATION_STOPPED');
    }
});

test('a slow provider cannot lock the drawer or trigger overlapping helper calls after timeout',async t=>{
    clock(t);await start();
    const first=run();await flush();t.mock.timers.tick(18000);await first;
    await emit('GENERATION_STOPPED');
    switchField.checked=false;await switchField.onchange();assert.equal(c.chatMetadata[ID].enabled,false);
    switchField.checked=true;await switchField.onchange();assert.equal(c.chatMetadata[ID].enabled,true);
    await run();
    assert.equal(requests.length,1);
    assert.match(status(),/중복 호출 생략/);
    assert.match(c.prompt,/RP direction/);
    requests[0].reject(Error('discard me'));await flush();
    await emit('GENERATION_STOPPED');
    const next=run();await flush();assert.equal(requests.length,2);
    requests[1].resolve('{"plan":""}');await next;
    assert.match(status(),/작가 판독 완료/);
    await emit('GENERATION_STOPPED');
});

test('chat change ends the local wait immediately, even before dispatch, and ignores a late result',async t=>{
    clock(t);await start();
    const early=run();await emit('CHAT_CHANGED');await early;
    assert.equal(requests.length,0);
    let done=false;
    const pending=run().then(()=>{done=true;});await flush();
    assert.equal(requests.length,1);
    c.room+='new';await emit('CHAT_CHANGED');await flush();
    assert(done);await pending;assert(!c.prompt);
    requests[0].resolve('Stale reply.');await flush();t.mock.timers.tick(90000);
    assert(!c.prompt);assert(!status());assert.equal(read(c).logs.length,0);
});

test('when the writer is allowed more time, Jev and writer waits are measured separately',async t=>{
    clock(t);await start({writerTimeout:'30',mode:'server',combine:true});
    let count=0;
    t.mock.method(globalThis,'fetch',async()=>{
        count++;t.mock.timers.tick(500);
        const values={stalled:.15,decision:.1,emotional:.11,repetition:.2,descriptive:.1,hook:.09};
        return Response.json({protocol:2,answers:Object.fromEntries(Object.entries(values).map(([k,noul])=>[k,{type:'noul',noul}]))});
    });
    const turn=run();await flush();
    assert.equal(count,1);assert.equal(requests.length,1);
    t.mock.timers.tick(20250);
    requests[0].resolve('{"plan":""}');await turn;
    assert.match(status(),/Jev 판독 완료.*작가 판독 완료/);
    const log=await finish();
    assert.equal(log.timings.jev,500);assert.equal(log.timings.writer,20250);
    assert(!('helper' in log.timings));
});

test('provider error details never reach the UI or writer log and the next request remains available',async t=>{
    clock(t);await start();
    const turn=run();await flush();
    requests[0].reject(Object.assign(Error('PRIVATE_PAYLOAD'),{safeMessage:'PRIVATE_TOKEN'}));await turn;
    assert.match(status(),/작가 · 분석 실패/);assert.doesNotMatch(status()+nodes.pre.textContent,/PRIVATE/);
    const log=await finish();
    assert.doesNotMatch(JSON.stringify(log),/PRIVATE/);
    c.chat.push({name:'Lee',mes:'Thanks.',is_user:true});
    const next=run();await flush();assert.equal(requests.length,2);
    requests[1].resolve('{"plan":""}');await next;await emit('GENERATION_STOPPED');
    await start({mode:'server',writer:false});
    t.mock.method(c,'getRequestHeaders',()=>{throw Object.assign(Error('PRIVATE_HEADER'),{safeMessage:'PRIVATE_HEADER'});});
    await run();
    assert.doesNotMatch(status()+nodes.pre.textContent,/PRIVATE/);
    assert.doesNotMatch(JSON.stringify(await finish()),/PRIVATE/);
});

test('the simple action helper retains its own 18-second limit and timing field',async t=>{
    clock(t);await start({writer:false,writerTimeout:'45'});
    const turn=run();await flush();assert.equal(requests.length,1);
    t.mock.timers.tick(18000);await flush();
    assert.match(status(),/기존 AI · 응답 시간 초과 \(18초\)/);await turn;
    const log=await finish();
    assert.equal(log.timings.helper,18000);
    assert(!('writer' in log.timings));
    requests[0].resolve('Late suggestion.');await flush();
    assert(!c.prompt);
});
