import {test} from 'node:test';
import assert from 'node:assert/strict';
import {catalog,binding,currentWorld,saveWorld,bindWorld,CATALOG,BINDING,WORLD_LIMITS} from '../world-catalog.js';
import {exportJournal} from '../ledger.js';

const fresh=()=>({extensionSettings:{untouched:42},chatMetadata:{unrelated:7},getCurrentChatId:()=>'alice',
    chat:[],saves:0,links:0,saveSettingsDebounced(){this.saves++;},async saveMetadata(){this.links++;}});
const base=()=>({mode:'basic',id:'',semantic:false,judge:false});
const source={book:'Harbour',uid:'0',digest:'a'.repeat(64)};
const definition=()=>({name:'Coast',books:['Harbour',' Ships '],publicBooks:['Harbour'],
    rules:[{title:'Speed',text:'This channel has a limit.',scope:'public',source:{...source}},
        {title:'Key',text:'Milo keeps a key.',when:'Door',scope:'actor',actor:'Milo',kind:'knowledge'},
        {title:'Hidden',text:'Hidden ledger.',scope:'private'}]});

test('account worlds share definitions across rooms and groups, without merging room history, preferences or consent',async()=>{
    const c=fresh(),input=definition(),initialMeta=c.chatMetadata;
    assert.deepEqual(catalog(c),[]);
    assert.deepEqual(binding(c),base());
    const created=await saveWorld(c,{...input,apiKey:'not-stored',logs:['not-stored']});
    assert.equal(created.revision,1);
    assert.match(created.id,/^[0-9a-f]{32}$/);
    assert.equal(new Set(created.rules.map(r=>r.id)).size,3);
    assert.deepEqual(created.rules[0].source,source);
    assert.deepEqual(created.publicBooks,['Harbour']);
    assert.deepEqual(created.books,['Harbour',' Ships ']);
    assert.equal(currentWorld(c),null);
    assert.deepEqual(c.chatMetadata,{unrelated:7});
    assert.doesNotMatch(JSON.stringify(c.extensionSettings),/not-stored/);
    assert.equal(c.saves,1);
    const selection={mode:'detail',id:created.id,semantic:true,judge:true};
    assert.deepEqual(await bindWorld(c,selection),selection);
    const snapshot=JSON.parse(JSON.stringify({extensionSettings:c.extensionSettings,chatMetadata:c.chatMetadata}));
    assert.deepEqual(binding(snapshot),selection);
    assert.deepEqual(currentWorld(snapshot),created);
    assert.doesNotMatch(JSON.stringify(c.chatMetadata),/Hidden|Milo|Coast|Harbour/);
    assert.doesNotMatch(JSON.stringify(exportJournal(c)),new RegExp(created.id+'|Harbour'));
    input.rules[0].source.uid='mutated';
    created.books.pop();
    currentWorld(c).rules[0].source.uid='mutated';
    assert.deepEqual(currentWorld(c),currentWorld(snapshot));
    c.chatMetadata={};c.groupId='squad';
    assert.equal(currentWorld(c),null);
    assert.deepEqual(await bindWorld(c,{mode:'auto',id:created.id}),{...base(),mode:'auto',id:created.id});
    const updated=await saveWorld(c,{...currentWorld(c),name:'Coast 2'});
    assert.equal(updated.revision,2);
    assert.equal(c.extensionSettings.untouched,42);
    await assert.rejects(saveWorld(c,created),/변경/);
    await bindWorld(c,{mode:'basic'});
    assert.deepEqual(binding(c),base());
    c.chatMetadata=initialMeta;
    assert.deepEqual(binding(c),selection);
    assert.deepEqual(currentWorld(c),updated);
    c.extensionSettings={};
    assert.equal(currentWorld(c),null);
    await assert.rejects(bindWorld(c,selection));
    await assert.rejects(saveWorld(c,updated));
    assert.deepEqual(c.extensionSettings,{});
});

test('unavailable or invalid world data never starts a connection and cannot be silently overwritten',async()=>{
    const c=fresh();
    const w=await saveWorld(c,{name:'Empty'});
    assert.deepEqual(w.books,[]);
    assert.deepEqual(w.rules,[]);
    assert.deepEqual(w.publicBooks,[]);
    const good=c.extensionSettings[CATALOG],link={mode:'auto',id:w.id};
    const metadata=c.chatMetadata;
    for(const malformed of [null,{version:2,worlds:[]},{version:1,worlds:[w,w]},
        {version:1,worlds:[{...w,rules:[{scope:'public',title:'t',text:'x'}]}]}]){
        c.extensionSettings[CATALOG]=malformed;
        assert.deepEqual(catalog(c),[]);
        await assert.rejects(saveWorld(c,{name:'Another'}));
        await assert.rejects(bindWorld(c,link));
        assert.equal(c.extensionSettings[CATALOG],malformed);
    }
    c.extensionSettings[CATALOG]=good;
    for(const malformed of [null,{version:2,...link,semantic:true},{version:1,...link,semantic:'yes'},
        {version:1,...link,semantic:true,judge:1},{version:1,mode:'unexpected',semantic:false,id:w.id}]){
        metadata[BINDING]=malformed;
        assert.deepEqual(binding(c),base());
        assert.equal(currentWorld(c),null);
        await assert.rejects(bindWorld(c,link));
        assert.equal(metadata[BINDING],malformed);
    }
    metadata[BINDING]={version:1,...link,semantic:true};
    assert.deepEqual(binding(c),{...link,semantic:true,judge:false});
    assert.equal(c.saves,1);
    assert.equal(c.links,0);
    c.getCurrentChatId=()=>null;
    await assert.rejects(bindWorld(c,link));
});

test('invalid scopes, ambiguous permissions, duplicate IDs, stale source formats and excessive catalog sizes are rejected',async()=>{
    const c=fresh();
    const {rules}=definition(),r=rules[0];
    for(const bad of [{name:'  '},{name:'x'.repeat(WORLD_LIMITS.name+1)},{books:['same','same']},
        {books:Array.from({length:WORLD_LIMITS.books+1},(_,i)=>String(i))},{publicBooks:['Elsewhere']},
        {rules:[{...r,id:'a'},{...r,id:'a'}]},{rules:[{...r,actor:'Milo'}]},
        {rules:[{...r,scope:'unknown'}]},{rules:[{...r,scope:'actor'}]},
        {rules:[{...r,text:'x'.repeat(WORLD_LIMITS.text+1)}]},{rules:[{...r,source:{...source,digest:'fake'}}]},
        {rules:[{...r,source:{...source,uid:0}}]},{rules:[{...r,source:null}]}]){
        await assert.rejects(saveWorld(c,{...definition(),...bad}));
    }
    assert.deepEqual(c.extensionSettings,{untouched:42});
    const full={name:'large',rules:Array.from({length:WORLD_LIMITS.rules},()=>({...r,text:'가'.repeat(WORLD_LIMITS.text)}))};
    await saveWorld(c,full);
    await assert.rejects(saveWorld(c,full),/512/);
    assert.equal(catalog(c).length,1);
    assert.equal(c.saves,1);
});

test('saving failures restore the original account and room but never overwrite a newer value or another chat',async()=>{
    const c=fresh();
    const original=c.saveSettingsDebounced;
    c.saveSettingsDebounced=()=>{throw Error('provider message');};
    await assert.rejects(saveWorld(c,definition()),/저장 요청 실패/);
    assert(!Object.hasOwn(c.extensionSettings,CATALOG));
    c.saveSettingsDebounced=original;
    const w=await saveWorld(c,definition());
    const link={mode:'auto',id:w.id};
    const account=c.extensionSettings;
    let resolve;
    c.saveSettingsDebounced=()=>new Promise(r=>{resolve=r;});
    const saving=saveWorld(c,{...w,name:'changed'});
    assert.deepEqual(catalog(c),[w]);
    await assert.rejects(saveWorld(c,w),/저장 중/);
    resolve(false);
    await assert.rejects(saving);
    assert.deepEqual(catalog(c),[w]);
    const pending=saveWorld(c,{...w,name:'changed'});
    const replacement=account[CATALOG]={version:1,worlds:[{...w,name:'updated elsewhere'}]};
    resolve(false);
    await assert.rejects(pending);
    assert.equal(account[CATALOG],replacement);
    c.saveMetadata=async()=>({ok:false});
    await assert.rejects(bindWorld(c,link));
    assert(!Object.hasOwn(c.chatMetadata,BINDING));
    c.saveMetadata=async()=>{};
    await bindWorld(c,link);
    const old=c.chatMetadata;
    c.saveMetadata=()=>new Promise(r=>{resolve=r;});
    const change=bindWorld(c,{...link,semantic:true,judge:true});
    assert.deepEqual(binding(c),{...base(),...link});
    await assert.rejects(bindWorld(c,link),/저장 중/);
    c.chatMetadata={elsewhere:1};
    resolve(false);
    await assert.rejects(change);
    assert.deepEqual(c.chatMetadata,{elsewhere:1});
    assert.deepEqual(binding({chatMetadata:old}),{...base(),...link});
});
