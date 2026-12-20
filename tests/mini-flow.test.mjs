import test from 'node:test';
import assert from 'node:assert/strict';
import {ID} from '../runtime.js';
import {read} from '../ledger.js';
import {preferences} from '../preferences.js';
class Element{
    constructor(){this.events={};this.classList={toggle(){}};this.nodes={};this.innerHTML='';this.value='';}
    addEventListener(k,fn){this.events[k]=fn;}
    querySelector(k){return this.nodes[k]??=new Element();}
    querySelectorAll(){return [];}
    append(n){this.child=n;}
    attachShadow(){return shadow;}
    replaceChildren(){this.innerHTML='';}
    showModal(){this.open=true;}
    close(){this.open=false;this.events.close?.();}
    setAttribute(){}
}
const parent=new Element(),shadow=new Element(),drawer=new Element();
const node=k=>shadow.querySelector(k),shell=()=>node('#shell').innerHTML,modal=()=>node('#modal').innerHTML;
const click=async act=>{
    assert((shell()+modal()).includes('data-act="'+act+'"'),act+' missing '+shell().match(/data-act=[^>]+/g));
    shadow.events.click({target:{closest:()=>({dataset:{act}})}});
    await new Promise(resolve=>setImmediate(resolve));
};
const select=async(key,value)=>{
    shadow.events.change({target:{dataset:{key},value}});
    await new Promise(resolve=>setImmediate(resolve));
};
const callbacks={};
const emit=async(k,...a)=>{for(const fn of callbacks[k]||[])await fn(...a);};
globalThis.document={body:new Element(),createElement:()=>new Element(),getElementById:()=>null,
    querySelector:k=>k==='#leftSendForm'?parent:drawer};
const c={characterId:0,characters:[{avatar:'Ada.png'},{avatar:'Mark.png'}],name2:'Ada',name1:'Lee',
    chatMetadata:{},extensionSettings:{},chat:[{name:'Ada',mes:'She turned over the page. “What now?”'}],
    id:'a',getCurrentChatId:()=>c.id,mainApi:'openai',chatCompletionSettings:{prompts:[],prompt_order:[{character_id:100001,order:[]}]},
    saveMetadata:async()=>{if(c.offline)throw Error('offline');},
    saveSettingsDebounced:()=>c.queued++,queued:0,
    eventTypes:new Proxy({},{get:(_,k)=>k}),eventSource:{on:(k,fn)=>(callbacks[k]??=[]).push(fn)},
    setExtensionPrompt:(_,v)=>c.injected=v,getCharacterCardFields:()=>({}),generateRaw:async()=>{throw Error('no paid calls');}};
globalThis.SillyTavern={getContext:()=>({...c})};
await import('../index.js');
const switchRoom=async(id,meta={},actor=0)=>{
    c.id=id;c.chatMetadata=meta;c.characterId=actor;
    await emit('CHAT_CHANGED',id);
};
test('mini controls, new chat and existing exceptions, rollback, voice pin and restore via real entrypoint',async t=>{
    parent.child.onclick();
    t.after(()=>node('#desk').close());
    assert.match(shell(),/미니 감독/);
    assert.match(shell(),/작가 모드/);
    await click('set:enabled');
    assert(c.chatMetadata[ID].enabled);
    await select('mode','server');
    await click('writer');
    assert.match(modal(),/요금/);await click('dismiss');assert(!c.chatMetadata[ID].writer);
    await click('writer');await click('confirm');
    const a=c.chatMetadata;
    assert(a[ID].combine&&a[ID].writer&&a[ID].enabled);
    assert.equal(a[ID].mode,'server');
    await select('freedom','free');
    await click('defaults');node('#auto-character').checked=true;await click('saveDefault:character');
    assert.equal(c.queued,1);assert(preferences(c).selected.enabled);
    await click('set:enabled');assert.equal(a[ID].enabled,false);
    await switchRoom('existing');
    await emit('MESSAGE_RECEIVED',0,'first_message');
    assert(!c.chatMetadata[ID]);
    await click('activate');await click('confirm');
    assert(c.chatMetadata[ID].writer&&c.chatMetadata[ID].enabled);
    await switchRoom('new');await emit('CHAT_CREATED');
    assert.equal(c.chatMetadata[ID].freedom,'free');assert(c.chatMetadata[ID].enabled);
    await switchRoom('a',a);await emit('CHAT_CREATED');
    assert.equal(a[ID].enabled,false);
    await switchRoom('other',{},1);await emit('CHAT_CREATED');assert(!c.chatMetadata[ID]);
    await switchRoom('offline');
    c.offline=true;await emit('CHAT_CREATED');assert(!Object.hasOwn(c.chatMetadata,ID));
    c.offline=false;await emit('CHAT_CREATED');assert(c.chatMetadata[ID].enabled);
    await click('tab:0');await click('menu');await click('tab:5');await click('scene:0');await click('pin:0');await click('confirm');
    assert.match(shell(),/표본 고정/);
    assert.equal(read(c).records[0].locked,true);
    assert(!JSON.stringify(c.chatMetadata).includes('What now'));
    await click('unpin:0');await click('confirm');assert.equal(read(c).records[0].status,'dropped');
    await click('mini');await click('writer');assert(!c.chatMetadata[ID].writer);
    await click('defaults');node('#auto-global').checked=false;await click('saveDefault:global');
    c.groupId='test';await switchRoom('group');await emit('GROUP_CHAT_CREATED');
    assert.equal(c.chatMetadata[ID].enabled,false);assert.equal(c.chatMetadata[ID].mode,'server');
    await click('defaults');assert(!modal().includes('saveDefault:character'));
    await click('forget:global');await click('confirm');assert.equal(preferences(c).global,null);
});
