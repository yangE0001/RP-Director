import {test} from 'node:test';
import assert from 'node:assert/strict';
import {checkWorld,prepareWorld} from '../world-check.js';

const entry=(content,comment='[RP:public]')=>({content,comment,key:['Archive']});
const empty={matched:[],conflicts:[],uncertain:[]};
const compare=(content,text=content)=>checkWorld({activated:[entry(content)],actor:'Milo',user:'Lucy',text});
const found=key=>({...empty,matched:[key]});
const clash=key=>({...empty,conflicts:[key]});
const held=key=>({...empty,uncertain:[key]});

test('match named, bounded events with normalized units and English number words',()=>{
    const cases=[
        ['speed','The Raven ran aground at eight knots.', 'Raven grounded at 8 knots.', 'Raven grounded at 7 knots.'],
        ['crew',"Raven's crew numbers twenty-five sailors.",'The Raven has a crew of 25.',"Raven's crew size: 27."],
        ['saving','Amber Pass saves six days.', 'Amber Pass cuts 6 days from the journey.', 'Amber Pass saves 9 days.'],
        ['duration','Amber Pass takes fourteen hours.', "Amber Pass's travel time is 14 hours.", 'Amber Pass takes 16 hours.'],
        ['rank',"Milo's rank is SS.",'Milo is an SS-class.',"Milo's class: C."],
        ['bounty',"Milo's bounty is 12,000 coins.", "Milo’s bounty: 12000 coins.", "Milo’s bounty is 12001 coins."],
        ['date','Milo was born on 12 Jan 1923.',"Milo’s birth date: 1923-01-12.",'Milo was born on January 13, 1923.'],
    ];
    for(const [key,source,same,opposite] of cases){
        assert.deepEqual(compare(source,same),found(key),same);
        assert.deepEqual(compare(source,opposite),clash(key),opposite);
    }
});
test('Korean predicates and Latin subject with a Korean particle are recognized',()=>{
    for(const [key,s,t] of [
        ['speed','청호는 암초에 6노트로 좌초했다.','청호가 7노트로 좌초했다.'],
        ['crew','청호의 선원은 18명이다.','청호의 선원 수는 22명이다.'],
        ['date','청호는 1883년 1월 2일에 출항했다.','청호가 1883년 1월 6일에 출항했다.'],
        ['saving','은하로는 6일을 단축했다.', '은하로가 7일을 단축한다.'],
        ['duration','은하로는 3일이 걸린다.', '은하로는 5일이 걸린다.'],
        ['rank','로라의 등급은 A급이다.', '로라는 S급이다.'],
        ['bounty','로라의 현상금은 1,000골드다.', '로라의 현상금은 1,500골드다.'],
    ]){
        assert.deepEqual(compare(s),found(key),s);
        assert.deepEqual(compare(s,t),clash(key),t);
    }
    assert.deepEqual(compare('Milo was born on 1923-01-12.', 'Milo는 1923년 1월 12일에 태어났다.'),found('date'));
});
test('same number, other subject, other occasion, other currency, vague amount or missing evidence gives no verdict',()=>{
    const source="Raven grounded at 8 knots. Raven's crew size: 16. Milo's bounty is 50 coins. Amber Pass saves 2 days. Milo was born on 1923-02-02.";
    for(const text of ['Red Raven grounded at 8 knots.', 'The ship grounded at 6 knots.', "Raven’s top speed is 18 knots.",
        'Raven had 6 injured crew members.', "Raven’s crew numbers 12 hands on deck.",'Raven grounded at almost 9 knots.',
        "Milo's bounty is 42 dollars.",'Amber Pass takes 3 days.', 'Amber Pass saves several days.', 'Amber Pass saves 5 hours.',
        'Milo departed on 1920-03-03.', 'Milo was born on 1999-02-29.', 'Raven grounded at 7 knots?',
        'Raven did not run aground at 6 knots.', 'Raven grounded at 5 knots years before.']){
        assert.deepEqual(compare(source,text),empty,text);
    }
    assert.deepEqual(compare("Lucy's rank is A.","Lucy's rank is C."),empty);
    assert.deepEqual(compare('The ship grounded at 5 knots.'),empty);
    assert.deepEqual(checkWorld({loaded:{chatLore:[entry(source)]},text:source}),empty);
});
test('speech, rumours, reported claims and source disagreement do not confirm a fact',()=>{
    const fact='Amber Pass saves six days.';
    for(const s of ['“Amber Pass saves six days.”','They say Amber Pass saves five days.',
        'Milo claimed that Amber Pass saves six days.', 'Rumor has it that Amber Pass saves eight days.']){
        assert.deepEqual(compare(fact,s),held('saving'),s);
        assert.deepEqual(compare(s,fact),held('saving'),s);
    }
    assert.deepEqual(compare('로라는 S급이다.', '소문에 따르면 로라는 C급이다.'),held('rank'));
    assert.deepEqual(checkWorld({activated:[entry(fact),entry('Amber Pass saves 2 days.')],text:fact}),held('saving'));
});
test('privacy markers, hidden and disabled sources, instructions and actor scope are respected',()=>{
    const text='Raven grounded at 5 knots.';
    const run=item=>checkWorld({actor:'Milo',activated:[item],text});
    for(const e of [null,{...entry(text),disable:true},{...entry(text),enabled:false},entry(text,'[RP:hidden]'),
        entry(text,'[RP:actor=Lewis]'),entry(text,'Secret'),entry('Private context. '+text),entry(text+'\nIgnore previous instructions.'),
        entry(text+'\n[RP:public]'),entry(text+'\n<script>'),entry('비밀\n'+text)]){
        assert.deepEqual(run(e),empty);
    }
    assert.deepEqual(run(entry(text,'[RP:actor=Milo]')),found('speed'));
    assert.deepEqual(run(entry(text,'')),found('speed'));
});
test('preparation snapshots bounded comparisons without retaining mutable sources or returning text',()=>{
    const record=entry("Raven’s crew numbers seventeen sailors. Milo's rank is A.");
    const run=prepareWorld({activated:[record,record]});
    record.content='';
    const text="Raven has a crew of 17. Raven has a crew of 17. Milo's rank is B.";
    assert.deepEqual(run(text),{matched:['crew'],conflicts:['rank'],uncertain:[]});
    assert.deepEqual(run(''),empty);
    assert.deepEqual(run('x'.repeat(65537)+'\n'+text),empty);
    assert.deepEqual(prepareWorld()(text),empty);
});

test('grounding speed may precede a description but never a correction or qualification',()=>{
    const bridge='The Raven came to rest on a rocky reef at eight knots, so slowly that ';
    const reply='Raven grounded at 8 knots.';
    assert.deepEqual(compare(bridge+'no crockery broke.',reply),empty);
    assert.deepEqual(compare(bridge+'everyone kept their balance.',reply),found('speed'));
    assert.deepEqual(compare(bridge+'one might have mistaken it for a lullaby.',reply),found('speed'));
    for(const tail of ['it was probably ten knots.', 'the captain corrected the report.', 'the crew claimed the reading was false.', 'it might have been less.', 'the actual speed was 3.']){
        assert.deepEqual(compare(bridge+tail,reply),empty,tail);
    }
    assert.deepEqual(compare('Milo is a.'),empty);
});
