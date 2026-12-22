import test from 'node:test';
import assert from 'node:assert/strict';
import {listBooks,loadBook} from '../world-books.js';

const wi={selected_world_info:['All','missing'],METADATA_KEY:'world_info',
    world_info:{charLore:[{name:'A.01',extraBooks:['Extra','All']},{name:'B',extraBooks:['Other']}]}
};
const names=['Other','All','Main','Extra','Chat','Persona','Side',' Blank ','All',null,''];
function context(){
    return {
        getWorldInfoNames:()=>names,
        chatMetadata:{world_info:'Chat'},powerUserSettings:{persona_description_lorebook:'Persona'},
        characterId:0,characters:[
            {avatar:'A.01.png',name:'Display name',data:{extensions:{world:'Main'}}},
            {avatar:'B.png',data:{extensions:{world:'Side'}}},
        ],
        getWorldInfoPrompt(){assert.fail('must not rescan');},
        saveWorldInfo(){assert.fail('must never change source');},
    };
}
const linked=items=>items.filter(item=>item.linked).map(item=>item.name);
test('read-only catalog suggests global, chat, persona, card and auxiliary links with exact identifiers',async()=>{
    const c=context();
    const all=await listBooks(c,wi);
    assert.deepEqual(linked(all),['All','Main','Extra','Chat','Persona']);
    assert.deepEqual(all.map(item=>item.name),names.slice(0,8));
    assert.deepEqual(linked(await listBooks(c,{})),['Main','Chat','Persona']);
    await assert.rejects(listBooks({},{}),/목록/);
});
test('group links suggest only present enabled members, without trusting a stale personal speaker',async()=>{
    const c=context();
    c.groupId='5';
    c.groups=[{id:5,members:['A.01.png','B.png','unavailable.png'],disabled_members:['A.01.png']}];
    assert.deepEqual(linked(await listBooks(c,wi)),['Other','All','Chat','Persona','Side']);
    c.groups[0].disabled_members=[];
    assert.deepEqual(linked(await listBooks(c,wi)),['Other','All','Main','Extra','Chat','Persona','Side']);
});
test('entry snapshots keep conditions and protected labels, pin provenance and isolate nested fields',async()=>{
    const c=context();
    const source={entries:{0:{uid:0,key:['foo'],content:'alpha',world:'Other',disable:true},
        2:{content:'beta',comment:'[RP:hidden]',characterFilter:{names:['A']}}}};
    c.loadWorldInfo=async name=>{assert.equal(name,'Main');return source;};
    const rows=await loadBook(c,'Main');
    assert.deepEqual(rows.map(row=>[row.world,row.uid]),[['Main',0],['Main','2']]);
    assert.equal(rows[0].disable,true);assert.equal(rows[1].comment,'[RP:hidden]');
    rows[1].characterFilter.names.push('B');
    assert.deepEqual(source.entries[2].characterFilter.names,['A']);
    assert.equal(source.entries[0].world,'Other');
});
test('invalid or missing books never pretend to be an empty snapshot',async()=>{
    const c=context();
    let calls=0;
    c.loadWorldInfo=async()=>{calls++;return null;};
    await assert.rejects(loadBook(c,'Missing'),/목록/);assert.equal(calls,0);
    for(const value of [null,{}, {entries:'bad'},{entries:{1:null}},
        {entries:[{uid:'2',content:'a'},{uid:2,content:'b'}]}]){
        c.loadWorldInfo=async()=>value;
        await assert.rejects(loadBook(c,'Main'));
    }
    c.loadWorldInfo=async()=>{throw Error('provider details');};
    await assert.rejects(loadBook(c,'Main'),/로어북을 읽지 못했어/);
});
test('only acknowledge empty books confirmed by ST file id, not title or a stale name',async t=>{
    const c=context();
    c.getRequestHeaders=()=>({'Content-Type':'application/json'});
    c.loadWorldInfo=async()=>({entries:{}});
    let files=[{file_id:'Other',name:'Main'}];
    t.mock.method(globalThis,'fetch',async (url,init)=>{
        assert.equal(url,'/api/worldinfo/list');assert.equal(init.method,'POST');
        return {ok:true,json:async()=>files};
    });
    await assert.rejects(loadBook(c,'Main'),/로어북을 읽지 못했어/);
    files=[{file_id:'Main',name:'Other'}];
    assert.deepEqual(await loadBook(c,'Main'),[]);
});
