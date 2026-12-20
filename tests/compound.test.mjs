import {test} from 'node:test';
import assert from 'node:assert/strict';
import {scene,study,compose,allowPlan,planBlockReason} from '../director.js';
import {inspectPreset} from '../preset.js';
import {studioSettings} from '../studio-settings.js';

const npc=mes=>({name:'Ada',mes});
const user=mes=>({name:'Lee',is_user:true,mes});
const preset=content=>inspectPreset({powerUserSettings:{sysprompt:{enabled:true,content}}});
const sample=[user('저쪽은?'),npc('그가 서랍 속에서 작은 열쇠를 꺼냈다.'),user('열쇠가 있었구나.')];
function args(scores={},options={},chat=sample) {
    return {actor:'Ada',rows:scene(chat),study:study(chat,'Ada'),profile:{rules:{detail:true}},scores,
        settings:studioSettings({enabled:true,mode:'server',combine:true,...options})};
}
test('594-character beta.3 case preserves emotion alongside an open choice, without inventing a hook',()=>{
    const a=args({stalled:.43,decision:.53,emotional:.61,repetition:.30,descriptive:.46,hook:.20});
    const d=compose(a);
    assert(d.prompt.length<594);
    assert.match(d.prompt,/reversible/);
    assert.match(d.prompt,/current feeling/);
    assert.match(d.prompt,/NPC/);
    assert.doesNotMatch(d.prompt,/one main beat|new plotlines|question|natural opening/);
    assert(!d.notes.includes('반응할 단서 제공'));
    assert(d.notes.includes('선택 필요 여부 확인')&&d.notes.includes('감정선 가볍게 유지'));
    assert.match(d.brief,/감정.*선택/);
    assert.match(planBlockReason(a),/선택.*감정/);
    assert(!allowPlan(a));
});
test('strong emotion and choice coexist even under pressure and forced escalation settings',()=>{
    const a=args({decision:.81,emotional:.75,stalled:.82,hook:.98},
        {resolution:'fast',pace:'fast',autonomy:'high',freedom:'free'},[npc('시간이 늦겠다.'),user('잠깐만 기다려.')]);
    const d=compose({...a,plan:'OUTCOME'});
    assert.match(d.prompt,/reversible/);
    assert.match(d.prompt,/unresolved feeling/);
    assert.match(d.prompt,/pressure/);
    assert.doesNotMatch(d.prompt,/OUTCOME|immediate consequence|Settle a due|unfinished task|developments/);
    assert.match(d.brief,/감정.*선택/);
});
test('give Jev priority over weak gesture matching and distinguish a missing signal from a measured zero',()=>{
    for(const value of [0,.2,.49]){
        const d=compose(args({hook:value}));
        assert(!d.notes.includes('반응할 단서 제공'));
    }
    for(const scores of [{hook:.6},{hook:.9},{}]){
        assert(compose(args(scores)).notes.includes('반응할 단서 제공'));
    }
    const d=compose({...args({hook:.9}),profile:preset('Never ask questions.')});
    assert.match(d.prompt,/without a question/);
});
test('freedom allows consequences while respecting limits, prompt constraints and answered choices',()=>{
    const a=args({decision:.1,hook:.1},{relationship:'slow',resolution:'fast'},[npc('같이 갈래?'),user('응, 같이 가자.')]);
    const d=compose(a);
    assert.equal(planBlockReason(a),'');
    assert.match(d.prompt,/consequences of established events/);
    assert.match(d.prompt,/trust changes gradual/);
    assert.match(d.prompt,/due consequence/);
    const restricted=compose({...a,settings:{freedom:'strict'}});
    assert.match(restricted.prompt,/established material only/);
    const p={...a,profile:preset('Never advance the plot.')};
    assert.match(planBlockReason(p),/프리셋/);
    assert.doesNotMatch(compose({...p,plan:'OUTCOME'}).prompt,/OUTCOME|consequences of established|due consequence/);
});
test('style is filtered for explicit register, status and quote format',()=>{
    const a=args();
    a.study.style='casual dialogue, straight quotes, short clauses, keep existing status formatting';
    assert.match(compose(a).prompt,/casual dialogue/);
    assert.doesNotMatch(compose(a).prompt,/status formatting/);
    const d=compose({...a,profile:preset('존댓말을 써. 따옴표는 쓰지 마. 상태창 생략.')});
    assert.doesNotMatch(d.prompt,/casual dialogue|straight quotes|status formatting/);
    assert.match(d.prompt,/short clauses/);
    assert.match(compose({...a,profile:preset('상태창 유지')}).prompt,/status formatting/);
});
test('optional writer risk indicators are bounded, non-disclosing and give way to user decisions',()=>{
    const a=args({hook:.1},{relationship:'fast'});
    const writer={extra:{rapport:.7,conflict:.9,raw:'HIDDEN'},additions:[{text:'HIDDEN'}]};
    const d=compose({...a,writer});
    assert.match(d.prompt,/change in trust/);
    assert.match(d.prompt,/contradictions/);
    assert.doesNotMatch(d.prompt,/earned rapport/);
    assert.doesNotMatch(JSON.stringify(d),/HIDDEN/);
    assert.doesNotMatch(d.brief,/Ada|Lee|열쇠/);
    assert.doesNotMatch(compose({...a,writer,scores:{decision:.8}}).prompt,/change in trust/);
    assert.equal(compose({...a,writer:{extra:{rapport:1.1,conflict:'0.9'}}}).prompt,compose(a).prompt);
});
