import test from 'node:test';
import assert from 'node:assert/strict';
import {syncVectors,queryVectors,VECTOR_ID} from '../world-vectors.js';

const c={getRequestHeaders:()=>({'X-CSRF-Token':'mock','Content-Type':'application/json'})};
const world='world-121',item=i=>({id:'entry-'+i,text:'Synthetic test text '+i});
function server(t){
    const calls=[],collections=new Map();
    const state={calls,collections};
    t.mock.method(globalThis,'fetch',async (url,opts)=>{
        const data=JSON.parse(opts.body);
        const {collectionId:key,items,hashes}=data;
        const action=url.split('/').at(-1);
        calls.push({url,opts,data,action});
        if(!collections.has(key))collections.set(key,[]);
        const saved=collections.get(key);
        const result=value=>({ok:true,json:async()=>value});
        if(state.fail===action)throw Error('private diagnostic');
        if(action==='list')return result(saved.map(row=>row.hash));
        if(action==='insert')saved.push(...items);
        if(action==='delete')collections.set(key,saved.filter(row=>!hashes.includes(row.hash)));
        if(action==='query')return result(state.reply||{hashes:saved.map(row=>row.hash),metadata:saved});
        return {ok:true};
    });
    return state;
}

test('world vectors are explicit, same-origin, scoped to one model source and updated incrementally',async t=>{
    const {calls,collections}=server(t);
    const rows=[item(1),item(2)];
    assert.deepEqual(await syncVectors(c,world,rows),{done:2,total:2});
    assert.deepEqual(calls.map(x=>x.action),['list','insert']);
    assert.deepEqual(Object.keys(calls[1].data.items[0]).sort(),['hash','index','text']);
    await syncVectors(c,world,rows.toReversed());
    assert.equal(calls.length,3);
    await syncVectors(c,'other',[item(1)]);
    const changed=[{...item(1),text:'Replacement'}];
    await syncVectors(c,world,changed);
    assert.deepEqual(calls.slice(-3).map(x=>x.action),['list','insert','delete']);
    assert.equal(calls.at(-2).data.items.length,1);
    assert.equal(calls.at(-1).data.hashes.length,2);
    assert.deepEqual(await queryVectors(c,world,changed,'new query'),[item(1).id]);
    assert.equal(calls.at(-1).data.searchText,'new query');
    assert(!calls.at(-1).opts.body.includes('Replacement'));
    await syncVectors(c,world,[]);
    assert.equal(collections.get(VECTOR_ID+world).length,0);
    assert.equal(collections.get(VECTOR_ID+'other').length,1);
    for(const {url,opts,data} of calls){
        assert.match(url,/^\/api\/vector\/(query|list|insert|delete)$/);
        assert.equal(data.source,'transformers');
        assert.equal(opts.mode,'same-origin');
        assert.equal(opts.credentials,'same-origin');
        assert.equal(opts.redirect,'error');
        assert.deepEqual(opts.headers,c.getRequestHeaders());
    }
});

test('search only returns allowed IDs with identical text and passing metadata, never raw hashes',async t=>{
    const state=server(t);
    const rows=[item(1),item(2),item(3)];
    await syncVectors(c,world,rows);
    const saved=state.collections.get(VECTOR_ID+world);
    const hashes=saved.map(x=>x.hash);
    state.reply={hashes,metadata:[saved[0],saved[0],{...saved[1],text:'wrong'}]};
    assert.deepEqual(await queryVectors(c,world,rows,'ask'),[rows[0].id]);
    state.reply={hashes,metadata:saved};
    assert.deepEqual(await queryVectors(c,world,[rows[2],{...rows[1],text:'new'}],'ask'),[rows[2].id]);
    state.reply={hashes};
    await assert.rejects(queryVectors(c,world,rows,'ask'),/형식/);
});

test('world embedding pause resumes with completed batches intact and no concurrent duplicate sync',async t=>{
    const state=server(t);
    const rows=Array.from({length:9},(_,i)=>item(i));
    const cancel=new AbortController(),progress=[];
    const task=syncVectors(c,world,rows,{signal:cancel.signal,onProgress:r=>{
        progress.push(r.done);
        if(r.done===4)cancel.abort();
    }});
    await assert.rejects(syncVectors(c,world,rows),/이미/);
    await assert.rejects(task,{name:'AbortError'});
    assert.deepEqual(progress,[0,4]);
    assert.equal(state.collections.get(VECTOR_ID+world).length,4);
    await syncVectors(c,world,rows,{onProgress:r=>progress.push(r.done)});
    assert.deepEqual(progress,[0,4,4,8,9]);
    assert.equal(state.collections.get(VECTOR_ID+world).length,9);
    state.fail='insert';
    await assert.rejects(syncVectors(c,world,[item(20)]),e=>!e.message.includes('private diagnostic'));
    assert.equal(state.collections.get(VECTOR_ID+world).length,9);
});

test('invalid or cancelled inputs never touch a server collection',async t=>{
    const {calls}=server(t);
    for(const id of ['','../wrong','x'.repeat(97)])await assert.rejects(syncVectors(c,id,[]));
    await assert.rejects(syncVectors(c,world,[item(1),item(1)]));
    await assert.rejects(syncVectors(c,world,[{...item(1),text:' '.repeat(100)}]));
    await assert.rejects(queryVectors(c,world,[item(1)],'q'.repeat(4097)));
    await assert.rejects(syncVectors(c,world,[item(1)],{signal:AbortSignal.abort()}),{name:'AbortError'});
    assert.deepEqual(await queryVectors(c,world,[],'query'),[]);
    assert.equal(calls.length,0);
});
