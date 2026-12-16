import test from 'node:test';
import assert from 'node:assert/strict';
import http from 'node:http';
import {once} from 'node:events';
import {init, payload as relayPayload} from '../optional/rp-director-jev/index.mjs';
import {payload,requestJev,probeServer} from '../jev.js';
import {cleanKey} from '../keys.js';

const state='[{"name":"Ada","text":"Here is the key."}]';
const answers=Object.fromEntries(Object.keys(payload(state).questions).map(k=>[k,{noul:.81,type:'noul'}]));
const signal=new AbortController().signal;
const headers={'Content-Type':'application/json','X-CSRF-Token':'test-only'};
const dummy='dummy-credential';

test('direct and relay have identical six-question contracts and reject embedded whitespace',()=>{
    assert.deepEqual(payload(state),relayPayload(state));
    assert.equal(Object.keys(answers).length,6);
    assert.equal(cleanKey('  Bearer '+dummy+'  '),dummy);
    assert.throws(()=>cleanKey('key with spaces'));
});

test('HTTP round trip from extension through local plug-in to simulated TypeSafe',async t=>{
    const routes={}, upstream=[],returned=[];
    let admin=true;
    await init({post:(path,fn)=>routes['/api/plugins/rp-director-jev'+path]=fn});
    const service=http.createServer(async(req,res)=>{
        let raw='';
        for await(const chunk of req)raw+=chunk;
        if(req.method!=='POST'||req.headers['x-csrf-token']!=='test-only'||!routes[req.url]){
            res.writeHead(400).end();return;
        }
        await routes[req.url]({user:{profile:{admin}},body:JSON.parse(raw)},{
            sendStatus:code=>res.writeHead(code).end(),
            json:data=>{
                returned.push(JSON.stringify(data));
                res.writeHead(200,{'Content-Type':'application/json'}).end(JSON.stringify(data));
            }
        });
    });
    service.listen(0,'127.0.0.1');
    await once(service,'listening');
    const base='http://127.0.0.1:'+service.address().port;
    const ordinary=globalThis.fetch, oldKey=process.env.TYPESAFE_API_KEY;
    delete process.env.TYPESAFE_API_KEY;
    t.after(()=>{
        service.close();service.closeAllConnections();
        if(oldKey===undefined)delete process.env.TYPESAFE_API_KEY;
        else process.env.TYPESAFE_API_KEY=oldKey;
    });
    let response=()=>Response.json({answers,extra:dummy});
    t.mock.method(globalThis,'fetch',async(url,options)=>{
        if(url.startsWith('/api/plugins/'))return ordinary(base+url,options);
        upstream.push({url,options});
        return response();
    });
    const call=(key=dummy,body=state)=>requestJev(body,key,true,headers,signal);
    assert.match(await probeServer(headers,signal),/확인 완료/);
    admin=false;
    await assert.rejects(probeServer(headers,signal),/403/);
    await assert.rejects(call(),/403/);
    admin=true;
    await assert.rejects(call(''),/503/);
    await assert.rejects(call('bad key'),/400/);
    await assert.rejects(call(dummy,'x'.repeat(12001)),/400/);
    assert.equal(upstream.length,0);
    const scores=await call();
    assert.equal(Object.keys(scores).length,6);
    assert.equal(scores.emotional,.81);
    assert.equal(upstream.length,1);
    const {url,options}=upstream[0];
    assert.equal(url,'https://api.typesafe.ai/v1/systemone');
    assert.deepEqual(JSON.parse(options.body),payload(state));
    assert.equal(options.headers.Authorization,'Bearer '+dummy);
    assert.equal(options.redirect,'error');
    assert(!returned.join('').includes(dummy));
    assert(!options.body.includes(dummy));
    assert(!JSON.stringify(options.headers).includes('test-only'));
    process.env.TYPESAFE_API_KEY='server-fallback';
    await call('');
    assert.equal(upstream.at(-1).options.headers.Authorization,'Bearer server-fallback');
    await call();
    assert.equal(upstream.at(-1).options.headers.Authorization,'Bearer '+dummy);
    response=()=>new Response(dummy,{status:401});
    await assert.rejects(call(),e=>e.message.includes('401')&&!e.message.includes(dummy));
    response=()=>Response.json({answers:{...answers,decision:{noul:1.1}}});
    await assert.rejects(call(),/502/);
    response=()=>{throw new DOMException(dummy,'TimeoutError');};
    await assert.rejects(call(),/504/);
    assert.equal(upstream.length,6);
});

test('legacy scores remain supported only for old relay and failures never disclose provider text',async t=>{
    const legacy={answers:{stalled:{noul:1},decision:{noul:0}}};
    let response=()=>Response.json(legacy);
    t.mock.method(globalThis,'fetch',()=>response());
    const call=server=>requestJev(state,dummy,server,headers,signal);
    assert.deepEqual(await call(true),{stalled:1,decision:0});
    await assert.rejects(call(false),/형식/);
    response=()=>Response.json({...legacy,protocol:2});
    await assert.rejects(call(true),/형식/);
    response=()=>new Response(dummy,{status:429});
    await assert.rejects(call(false),e=>e.message.includes('429')&&!e.message.includes(dummy));
    response=()=>{throw new TypeError(dummy);};
    await assert.rejects(call(false),e=>e.message.includes('직접 요청 실패')&&!e.message.includes(dummy));
});
