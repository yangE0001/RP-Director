import test from 'node:test';
import assert from 'node:assert/strict';
import {logDetail} from '../studio-panels.js';
import {observations,estimatedTokens} from '../diagnostics.js';
import {ID} from '../runtime.js';
import {read} from '../ledger.js';
import {usesWriter,studioSettings} from '../studio-settings.js';

test('diagnostics compare like scores, omit unknown values, and keep one set of numeric scores',()=>{
    const v={brief:'선택과 감정',scores:{hook:.2,decision:.53},calls:'작가 판독 완료',chars:100,tokens:28,refs:0,
        note:'Jev · 정체 0.43 · 선택 대기 0.53',extra:{opportunity:0,rapport:.72},prompt:'</textarea><img src=x>'};
    const html=logDetail(v,{decision:.5,hook:.25});
    assert.equal(html.split('0.53').length,2);
    assert.match(html,/\+0\.03/);assert.match(html,/−0\.05/);
    assert.match(html,/작가 AI 추정/);assert.match(html,/보류/);assert.match(html,/약 28 토큰/);
    assert.doesNotMatch(html,/0\.43|<img |NaN|undefined|문체 이탈/);
    assert.match(html,/공개 참조 0건/);
    assert.equal(estimatedTokens(''),0);
    assert.equal(estimatedTokens('12345678'),2);
    const extra=observations({scores:{emotional:0},previousScores:{emotional:.63},writer:{extra:{rapport:'0',conflict:2}}},false);
    assert.deepEqual(extra,{opportunity:0,emotion:.63});
    assert.deepEqual(observations({},true),{opportunity:1});
});

test('combined generation keeps choice and emotion, withholds proposed move, saves observations and retains voice',async()=>{
    const nodes={},root={querySelectorAll:()=>[],querySelector:k=>nodes[k]??={value:''},append(){}};
    globalThis.document={createElement:()=>root,getElementById:()=>null,querySelector:()=>root};
    const callbacks={};
    const npc=mes=>({name:'Ada',mes}),user=mes=>({name:'Lee',mes,is_user:true});
    const settings=studioSettings({enabled:true,mode:'server',combine:true,writer:true});
    let called=0,checked=0;
    const c={name2:'Ada',name1:'Lee',characterId:0,mainApi:'openai',
        chatMetadata:{[ID]:settings},getCurrentChatId:()=>'C1',getRequestHeaders:()=>({}),
        chatCompletionSettings:{prompts:[],prompt_order:[{character_id:100001,order:[]}]},
        chat:[npc('He walked past the corner. “There.”'),user('And then?'),
            npc('He set down the bowl. “Yes.”'),user('Where?'),
            npc('He brought out the key. “Here.”'),user('A key.')],
        getCharacterCardFields:()=>({}),saveMetadata:async()=>{},
        eventTypes:new Proxy({},{get:(_,k)=>k}),eventSource:{on:(k,fn)=>(callbacks[k]??=[]).push(fn)},
        setExtensionPrompt:(_,v)=>c.prompt=v,
        generateRaw:async req=>{called++;assert(req.responseLength===460);
            return JSON.stringify({plan:'Open the case.',extra:{initiative:.34,conflict:.87}});}};
    const emit=async(k,...a)=>{for(const fn of callbacks[k])await fn(...a);};
    globalThis.SillyTavern={getContext:()=>({...c})};
    globalThis.fetch=async url=>{
        checked++;assert.match(url,/rp-director-jev/);
        const values={stalled:.43,decision:.53,emotional:.61,repetition:.30,descriptive:.46,hook:.20};
        return Response.json({protocol:2,answers:Object.fromEntries(Object.entries(values).map(([k,noul])=>[k,{type:'noul',noul}]))});
    };
    await import('../index.js');
    const run=()=>globalThis.yuniRpDirectorIntercept(c.chat,8192,null,'normal');
    await run();
    assert(usesWriter(settings));assert.equal(called,1);assert.equal(checked,1);
    assert.match(c.prompt,/current feeling/);assert.match(c.prompt,/reversible/);
    assert.match(c.prompt,/third person/);assert.match(c.prompt,/contradictions/);
    assert.doesNotMatch(c.prompt,/Open the case|natural opening/);
    await emit('CHAT_COMPLETION_PROMPT_READY',{chat:[{content:c.prompt}]});
    c.chat.push(npc('He stood still and lowered his hand.'));
    await emit('MESSAGE_RECEIVED',6,'normal');await emit('GENERATION_ENDED');
    const l=read(c).logs[0];
    assert.match(l.calls,/작가 판독 완료.*행동 보류.*선택.*감정/);
    assert.match(l.delivery,/1회/);assert.equal(l.extra.conflict,.87);assert.equal(l.extra.opportunity,0);
    assert(l.tokens>0);assert.equal(l.voiceProfile.pov,'third person');
    assert(!JSON.stringify(l).includes('Open the case'));
    c.chat.push(user('More?'));settings.writer=false;
    await run();
    assert.equal(called,1);assert.equal(checked,2);
    assert.match(nodes['#rpd-status'].textContent,/보조 호출 생략.*선택.*감정/);
    await emit('GENERATION_STOPPED');
});

test('fast journal anchors preserve the exact beta.3 format across in-place edits and swipe changes',async()=>{
    const {anchors}=await import('../ledger.js');
    function legacy(history){
        let h=2166136261,b=874221;
        function append(hash,t){
            for(let i=0;i<t.length;i++)hash=Math.imul(hash^t.charCodeAt(i),16777619);
            return hash>>>0;
        }
        return ['start',...history.map(m=>{
            const text=JSON.stringify([m.name,m.is_user===true,m.is_system===true,m.swipe_id??0,m.mes,m.extra?.ooc_chat===true]);
            h=append(h,text);b=append(b,text.length+':'+text);
            return h.toString(36)+'-'+b.toString(36);
        })];
    }
    const chat=Array.from({length:180},(_,i)=>({name:i%2?'Kim':'Lee',is_user:i%2===0,mes:'문이 열린다 🚪 '+i}));
    const before=anchors(chat);
    assert.deepEqual(before,legacy(chat));
    assert.deepEqual(anchors(chat),before);
    chat[37].mes+='!';
    const after=anchors(chat);
    assert.deepEqual(after,legacy(chat));
    assert.notEqual(after.at(-1),before.at(-1));
    chat[37].mes=chat[37].mes.slice(0,-1);
    assert.deepEqual(anchors(chat),before);
    for(const change of [{swipe_id:1},{is_user:true},{is_system:true},{name:'Bo'},{extra:{ooc_chat:true}}]){
        Object.assign(chat[51],change);
        assert.deepEqual(anchors(chat),legacy(chat));
    }
    chat.splice(44,1);
    assert.deepEqual(anchors(chat),legacy(chat));
});
