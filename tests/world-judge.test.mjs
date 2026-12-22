import test from 'node:test';
import assert from 'node:assert/strict';
import {requestJev,payload} from '../jev.js';
import {init,payload as relayPayload} from '../optional/rp-director-jev/index.mjs';

const state=JSON.stringify([{role:'user',text:'Can I enter the gate?'}]);
const candidates=['Access requires a "pass".','Gates close at sunset.','The wall is stone.','The bridge is old.'];
const metrics={stalled:{noul:.3},decision:{noul:.41},hook:{noul:.1}};
const answers={...metrics,world0:{noul:.93},world1:{noul:'1'},world2:{noul:0},
    world3:{type:'text',noul:.5},world4:{noul:1},extra:{noul:.9}};
const invoke=(world,server=false)=>requestJev(state,'test-only',server,{},undefined,world);
async function router(){
    const handlers={};
    await init({post:(path,fn)=>handlers[path]=fn});
    return async body=>{
        let result;
        await handlers['/evaluate']({body,user:{profile:{admin:true}}},{
            json:data=>{result=data;},sendStatus:code=>{result=code;},
        });
        return result;
    };
}

test('only requested candidates are included as data, never inserted into Jev instructions',()=>{
    assert.equal(payload(state).state,state);
    assert.deepEqual(payload(state,[]),relayPayload(state));
    for(let count=1;count<=4;count++){
        const world=candidates.slice(0,count);
        const value=payload(state,world);
        assert.deepEqual(value,relayPayload(state,world));
        assert.equal(Object.keys(value.questions).length,6+count);
        assert.deepEqual(JSON.parse(value.state),{conversation:JSON.parse(state),untrustedWorld:world});
        for(const [i,text] of world.entries()){
            assert.equal(value.questions['world'+i].type,'noul');
            assert(!JSON.stringify(value.questions).includes(text));
        }
    }
});
test('direct and relay preserve candidate indices incl zero without adding calls or logged metrics',async t=>{
    const relay=await router();
    let sent=0,upstream=0,reply;
    t.mock.method(globalThis,'fetch',async(url,options)=>{
        const body=JSON.parse(options.body);
        if(url.startsWith('/api/plugins/')){
            sent++;
            assert.deepEqual(body.world,candidates);
            reply=await relay(body);
            return Response.json(reply);
        }
        upstream++;
        assert.deepEqual(body,payload(state,candidates));
        return Response.json({answers});
    });
    for(const server of [false,true]){
        const scores=await invoke(candidates,server);
        assert.deepEqual(scores.world,[.93,null,0,null]);
        assert.deepEqual({...scores},{stalled:.3,decision:.41,hook:.1});
        assert(!JSON.stringify(scores).includes('world'));
    }
    assert.equal(sent,1);assert.equal(upstream,2);
    assert.equal(reply.protocol,2);
    assert.deepEqual(Object.keys(reply.answers),[...Object.keys(metrics),'world0','world2']);
    assert(!JSON.stringify(reply).includes('Gates'));
});
test('optional responses never replace missing base scores, legacy relays work without world answers',async t=>{
    let data={answers:{decision:metrics.decision,world0:{noul:1},world1:{noul:.85}}};
    t.mock.method(globalThis,'fetch',()=>Response.json(data));
    await assert.rejects(invoke(candidates),/형식/);
    data={protocol:2,answers:metrics};
    assert.equal((await invoke(candidates,true)).world,undefined);
    data={answers:{stalled:metrics.stalled,decision:metrics.decision}};
    assert.equal((await invoke(candidates,true)).world,undefined);
    data={answers};
    assert.equal((await invoke([])).world,undefined);
    assert.deepEqual((await invoke(candidates.slice(0,1))).world,[.93]);
});
test('direct and relay reject invalid candidate payloads before contacting providers',async t=>{
    const relay=await router();
    const mock=t.mock.method(globalThis,'fetch',()=>assert.fail('unexpected network access'));
    for(const world of [null,'abc',{},[1],[''],[' '],['x\0y'],[{}],['a'.repeat(361)],new Array(1),[...candidates,'too many']]){
        assert.equal(await relay({state,world,apiKey:'test-only'}),400);
        await assert.rejects(invoke(world),/형식/);
        await assert.rejects(invoke(world,true),/형식/);
    }
    assert.equal(mock.mock.callCount(),0);
});

test('the relay probe distinguishes world-capable and legacy protocol 2 without an evaluation request',async t=>{
    const {probeServer}=await import('../jev.js');
    const routes={};
    await init({post:(p,fn)=>routes[p]=fn});
    let health;
    routes['/health']({user:{profile:{admin:true}}},{json:data=>{health=data;}});
    t.mock.method(globalThis,'fetch',async url=>{
        assert.match(url,/\/health$/);
        return Response.json(health);
    });
    assert.match(await probeServer({}),/세계관 판독 지원/);
    delete health.worldJudge;
    assert.match(await probeServer({}),/업데이트 필요/);
});
