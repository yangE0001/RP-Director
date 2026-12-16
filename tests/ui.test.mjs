// One simulated SillyTavern session; no provider or user credentials.
import {test} from 'node:test';
import assert from 'node:assert/strict';
import {ID} from '../runtime.js';

const checkboxes=['enabled','explore','combine'];
const fields=Object.fromEntries([...checkboxes,'mode','pace','detail'].map(setting=>[setting,{
    type:checkboxes.includes(setting)?'checkbox':'select-one',dataset:{setting}
}]));
const nodes={};
const root={
    querySelectorAll:()=>Object.values(fields),
    querySelector:k=>nodes[k]??={value:''},append(){}
};
globalThis.document={createElement:()=>root,getElementById:()=>null,querySelector:()=>root};
globalThis.isSecureContext=true;
const callbacks={},requests=[],generations=[];
const ctx={
    name2:'A',name1:'friend',characterId:0,chatMetadata:{[ID]:{enabled:true,mode:'base',pace:'fast',detail:'brief'}},
    chat:[{name:'A',mes:'It is time.'}],saveMetadata:async()=>{},
    getCurrentChatId:()=> 'chat1', getCharacterCardFields:()=>({personality:'thoughtful'}),
    eventSource:{on:(name,fn)=>(callbacks[name]??=[]).push(fn)},
    eventTypes:new Proxy({},{get:(_,k)=>k}),
    setExtensionPrompt:(key,v)=>{assert.equal(key,ID);ctx.injected=v;},
    generateRaw:async o=>{generations.push(o);return 'Offer the chart.';},
    getRequestHeaders:()=>({'Content-Type':'application/json'})
};
const emit=(event,...args)=>callbacks[event].forEach(fn=>fn(...args));
globalThis.SillyTavern={getContext:()=>ctx};
let status=200;
globalThis.fetch=async(url,o)=>{
    const body=JSON.parse(o.body);
    requests.push({url,body});
    const answers=Object.fromEntries(['stalled','decision','emotional','repetition','descriptive','hook']
        .map(k=>[k,{type:'noul',noul:k==='stalled'?.96:.08}]));
    return new Response(JSON.stringify({answers}),{status});
};
await import('../index.js');
const set=async(k,v)=>{
    const f=fields[k];f[f.type==='checkbox'?'checked':'value']=v;await f.onchange();
};
const run=()=>globalThis.yuniRpDirectorIntercept(ctx.chat,8192,null,'normal');
const key=nodes['input[type=password]'];

test('alpha settings restore independently; opt-in toggles are off; save failure restores UI',async()=>{
    assert.equal(fields.enabled.checked,true);
    assert.equal(fields.pace.value,'fast');
    assert.equal(fields.detail.value,'brief');
    assert.equal(fields.explore.checked,false);
    assert.equal(fields.combine.checked,false);
    const save=ctx.saveMetadata;
    ctx.saveMetadata=async()=>{throw Error('mock');};
    await set('explore',true);
    assert.equal(fields.explore.checked,false);
    assert.match(nodes['#rpd-save'].textContent,/실패/);
    ctx.saveMetadata=save;
    await set('explore',true);
    assert(fields.explore.checked&&!fields.combine.checked);
});
test('generation and comparison use selected provider only, and never write replies to chat',async()=>{
    const old=structuredClone(ctx.chat);
    for(const mode of ['base','helper','jev','server']){
        await set('mode',mode);
        if(mode==='jev')key.value='test-credential';
        if(mode==='server')assert.equal(key.value,'');
        for(const id of ['pay','daily','choice','current']){
            generations.length=requests.length=0;
            nodes['#rpd-scene'].value=id;
            await nodes['#rpd-compare'].onclick();
            const expected=mode==='helper'?3:2;
            assert.equal(generations.length,expected,mode+' '+id+' '+nodes['#rpd-progress'].textContent);
            assert.equal(requests.length,['jev','server'].includes(mode)?1:0);
            assert.equal(generations[0].prompt,generations.at(-1).prompt);
            assert(!generations[0].systemPrompt.includes('RP direction'));
            assert(generations.at(-1).systemPrompt.includes('RP direction'));
            assert.equal(nodes['#rpd-right'].textContent,'Offer the chart.');
        }
    }
    assert.deepEqual(ctx.chat,old);
    assert(!JSON.stringify(ctx.chatMetadata).includes('test-credential'));
});
test('combined mode uses Jev scores and one helper; authentication failure degrades gracefully',async()=>{
    await set('mode','jev');key.value='test-credential';
    await set('combine',true);
    generations.length=requests.length=0;
    await run();
    assert.equal(requests.length,1);
    assert.equal(generations.length,1);
    assert.match(ctx.injected,/Break the repeated/);
    assert.match(ctx.injected,/Offer the chart/);
    assert(!ctx.injected.includes(key.value));
    assert.equal(JSON.parse(generations[0].prompt).signals.stalled,.96);
    emit('GENERATION_ENDED');
    await set('combine',false);
    status=401;
    await run();
    assert.match(nodes['#rpd-status'].textContent,/401/);
    assert.match(nodes['#rpd-status'].textContent,/기본 모드/);
    assert(ctx.injected);
    emit('CHAT_CHANGED');assert(!ctx.injected);
    assert(!nodes.pre.textContent);
    status=200;
});
test('connection check works while normal extension is off and sends no chat history',async()=>{
    await set('enabled',false);
    key.value='test-credential';requests.length=0;
    await nodes['#rpd-test'].onclick();
    assert.equal(requests.length,1);
    assert(!requests[0].body.state.includes('It is time'));
    await run();
    assert.equal(requests.length,1);
    assert(!ctx.injected);
});
test('copy just the registered direction or the whole analysis, never the key or stale chat',async t=>{
    const copy=nodes['#rpd-copy-prompt'],all=nodes['#rpd-copy-all'];
    const manual=nodes['#rpd-copy-manual'],notice=nodes['#rpd-copy-status'];
    const writes=[];
    const clipboard={writeText:async value=>writes.push(value)};
    const saved=Object.getOwnPropertyDescriptor(globalThis,'navigator');
    Object.defineProperty(globalThis,'navigator',{configurable:true,value:{clipboard}});
    t.after(()=>{if(saved)Object.defineProperty(globalThis,'navigator',saved);else delete globalThis.navigator;});
    emit('CHAT_CHANGED');
    assert(copy.disabled&&all.disabled);
    await set('enabled',true);
    await set('mode','jev');
    key.value='sample-copy-token';
    await run();
    emit('CHAT_COMPLETION_PROMPT_READY',{chat:[{content:ctx.injected}]});
    const prompt=ctx.injected,count=requests.length;
    emit('GENERATION_ENDED');
    await copy.onclick();await all.onclick();
    assert.equal(writes[0],prompt);
    assert.equal(writes[1],nodes.pre.textContent);
    assert.match(writes[1],/Jev.*정체/);
    assert.match(writes[1],/1회 확인/);
    assert(!writes.join('').includes(key.value));
    assert.equal(requests.length,count);
    manual.focus=manual.select=()=>{};
    clipboard.writeText=async()=>{throw Error('denied');};
    await copy.onclick();
    assert(!manual.hidden&&manual.value===prompt);
    const pending=all.onclick();
    emit('CHAT_CHANGED');
    await pending;
    assert(copy.disabled&&all.disabled&&manual.hidden&&!manual.value&&!notice.textContent);
});
