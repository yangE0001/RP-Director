import test from 'node:test';
import assert from 'node:assert/strict';
import {EventEmitter} from 'node:events';
import {requestJev} from '../jev.js';
import {init} from '../optional/rp-director-jev/index.mjs';

const dummy='test-credential';
const state='[{"name":"A","text":"Can I wait?"}]';
const direct=(signal)=>requestJev(state,dummy,false,{},signal);
const partial={decision:{noul:0},emotional:{noul:.61},repetition:{noul:1},
    stalled:{noul:2},hook:{noul:'1'},descriptive:{type:'text',noul:0},unknown:{noul:1}};
const good={decision:0,emotional:.61,repetition:1};
async function relay(){
    const routes={};
    await init({post:(path,fn)=>routes[path]=fn});
    const res=Object.assign(new EventEmitter(),{
        sendStatus(code){this.status=code;},json(data){this.data=data;}
    });
    const call=()=>routes['/evaluate']({body:{apiKey:dummy,state},user:{profile:{admin:true}}},res);
    return {res,call};
}

test('direct and relay retain only finite known metrics; partial scores do not add API calls',async t=>{
    const {res,call}=await relay();
    const requests=t.mock.method(globalThis,'fetch',()=>Response.json({answers:partial,extra:dummy}));
    assert.deepEqual(await direct(),good);
    await call();
    assert.equal(res.listenerCount('close'),0);
    assert.equal(res.data.protocol,2);
    assert.equal(requests.mock.callCount(),2);
    assert.deepEqual(Object.keys(res.data.answers),Object.keys(good));
    assert(!JSON.stringify(res.data).includes(dummy));
    requests.mock.mockImplementation(()=>Response.json(res.data));
    assert.deepEqual(await requestJev(state,dummy,true,{}),good);
    assert.equal(requests.mock.callCount(),3);
});

test('reject missing choice signal and malformed structures consistently',async t=>{
    let answers;
    t.mock.method(globalThis,'fetch',()=>Response.json({answers}));
    for(answers of [null,[],{},'text',{...partial,decision:{noul:-.2},hook:{noul:.4}},
        {decision:{noul:0},hook:{noul:.2},unknown:{noul:1}}]){
        const {res,call}=await relay();
        await assert.rejects(direct(),/형식/);
        await call();
        assert.equal(res.status,502);
        assert.equal(res.listenerCount('close'),0);
    }
});

test('pre-cancel and body cancellation do not expose request reasons or consume another call',async t=>{
    const aborted=()=>{const c=new AbortController();c.abort(dummy);return c.signal;};
    const c=new AbortController();
    const requests=t.mock.method(globalThis,'fetch',async()=>({ok:true,json(){c.abort(dummy);throw Error(dummy);}}));
    const isCancelled=e=>e.name==='AbortError'&&!e.message.includes(dummy);
    await assert.rejects(direct(aborted()),isCancelled);
    assert.equal(requests.mock.callCount(),0);
    await assert.rejects(direct(c.signal),isCancelled);
    assert.equal(requests.mock.callCount(),1);
    requests.mock.mockImplementation(()=>{throw new DOMException(dummy,'TimeoutError');});
    await assert.rejects(direct(),e=>e.name==='TimeoutError'&&!e.message.includes(dummy));
});

test('relay aborts an in-flight evaluation when its client disconnects',async t=>{
    const {res,call}=await relay();
    let signal;
    t.mock.method(globalThis,'fetch',async(_,opts)=>{
        signal=opts.signal;
        return new Promise((_,reject)=>signal.addEventListener('abort',()=>reject(Error(dummy)),{once:true}));
    });
    const job=call();
    res.destroyed=true;
    res.emit('close');
    await job;
    assert(signal.aborted);
    assert.equal(res.data,undefined);
    assert.equal(res.status,undefined);
    assert.equal(res.listenerCount('close'),0);
});
