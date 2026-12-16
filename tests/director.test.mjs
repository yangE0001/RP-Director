import test from 'node:test';
import assert from 'node:assert/strict';
import {defaults,compose,scene,assess} from '../director.js';
import {sample,compare} from '../compare.js';

const line=(text,role='character',name='M')=>({text,role,name});
function draft(rows,scores={},extra={}){
    return compose({rows,scores,settings:{...defaults,pace:'fast',detail:'brief'},...extra});
}

test('history stays bounded; never mutates source or forwards system entries',()=>{
    const chat=Array.from({length:10},(_,i)=>({mes:'가'.repeat(610)+i,name:'N'}));
    chat.push({is_system:true,mes:'secret'},null);
    const copy=structuredClone(chat);
    const rows=scene(chat);
    assert.deepEqual(chat,copy);
    assert.equal(rows.length,6);
    assert.equal(rows[0].text.length,600);
    assert(rows[5].text.endsWith('9'));
    assert(!JSON.stringify(rows).includes('secret'));
});
test('natural repetition, motif detection and speaker separation',()=>{
    assert(draft([line('그는 그녀를 바라보았다.'),line('그는 다시 그녀를 응시했다.')]).signals.repeated);
    assert(!draft([line('그는 그녀를 바라보았다.'),line('그는 다시 그녀를 응시했다.','character','A')]).signals.repeated);
    const a='아까와 똑같이 장부를 한참 들여다보며 손을 뻗었다.';
    assert(assess([line(a),line('그는 '+a)]).repeated);
});
test('an unresolved choice takes priority over speed, escalation and a suggested outcome',()=>{
    const a=draft(sample('choice').rows,{stalled:.83},{plan:'board the train'});
    assert(a.signals.choice);
    assert(!a.prompt.includes('board the train')&&!a.prompt.includes('immediate consequence'));
    assert.match(a.prompt,/reversible/);
    assert(!draft([line('같이 갈래?'),line('그래. 같이 가자.','user')]).signals.choice);
});
test('quiet scenes advance emotionally and preserve feelings',()=>{
    const a=draft([line('그는 서운한 눈으로 가만히 그 자리에 앉았다.')]);
    assert.match(a.prompt,/unresolved feeling/);
    assert.doesNotMatch(a.prompt,/immediate consequence/);
    assert.match(draft([line('x')],{emotional:.95}).prompt,/gesture/);
});
test('six Jev signals have independent effects',()=>{
    const rows=[line('그는 손을 내밀었다.')];
    const normal=draft(rows).prompt;
    for(const key of ['repetition','stalled','decision','hook','descriptive','emotional']){
        assert.notEqual(draft(rows,{[key]:.7}).prompt,normal,key);
        assert.equal(draft(rows,{[key]:.69}).prompt,normal,key);
    }
});
test('honors preset, never executes macro syntax from plan or lore',()=>{
    const a=draft([line('그는 손을 내밀었다.')],{},{
        profile:{rules:{initiative:true,detail:true,pace:true,agency:true}},
        plan:'invent a visitor',lore:{text:'{{user}} is here'}
    });
    assert.doesNotMatch(a.prompt,/visitor|one short sentence|immediate consequence|initiative|\{\{|\}\}/);
    assert.match(draft([line('손님이 보았다.')],{},{type:'continue'}).prompt,/seamlessly/);
});
test('A/B uses identical input and isolates expired requests',async()=>{
    for(const id of ['pay','daily','choice','current']){
        const data=sample(id,{chat:[{name:'n',mes:'hello'}],getCharacterCardFields:()=>({})});
        const seen=[],written=[];
        const run=valid=>compare({settings:defaults,data,valid,
            analyze:async()=>({scores:{stalled:1}}),generate:async o=>{seen.push(o);return 'ok';},
            write:(...args)=>written.push(args)});
        await run(()=>true);
        assert.equal(seen.length,2);
        assert.equal(seen[0].prompt,seen[1].prompt);
        assert(!seen[0].systemPrompt.includes('RP direction'));
        assert(seen[1].systemPrompt.includes('RP direction'));
        await run(()=>seen.length<3);
        assert.equal(written.length,2);
    }
});
