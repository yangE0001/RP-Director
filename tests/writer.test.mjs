import test from 'node:test';
import assert from 'node:assert/strict';
import {writerRequest,parseWriter} from '../writer.js';

const stage={
    actor:'Dana',user:'Reese',
    settings:{freedom:'limited',clues:'active',mistakes:'auto',offstage:true,genre:'auto',apiKey:'notshared'},
    study:{genre:'해양 모험'}, signals:{stalled:.93,token:'notshared'},
    personality:'Dry and precise. {{user}}',
    rows:[
        {role:'character',name:'Owen',text:'Owen pointed at the damaged hinges.'},
        {role:'character',name:'Dana',text:'Dana secured the door and sent the sailor away.'},
        {role:'user',name:'Reese',text:'Tell me your plans {{secret}}'},
    ],
};
const clue={kind:'clue',actor:'Dana',title:'Missing key',text:'The captain kept the key.',
    evidence:'secured the door',cue:'Test the latch before leaving.'};
const event={kind:'event',actor:'Dana',title:'출입 통제',text:'다나가 문을 잠갔다.',evidence:'secured the door'};
const read=(fields,overrides={})=>parseWriter(JSON.stringify(fields),{...stage,...overrides});
const records=[
    {...clue,id:'r0',private:true,status:'open',evidence:'Old lock shown'},
    {...event,id:'r1',status:'open',locked:true},
    {...clue,actor:'Owen',id:'r2',status:'shown',private:true,cue:'another hidden cue'},
];

test('second model sees approved scene data, no keys, no private truth or foreign cue',()=>{
    const result=writerRequest({...stage,records,rows:[{role:'system',text:'blocked'},...stage.rows]});
    assert.equal(result.responseLength,460);
    assert(!result.prompt.includes('{{'));
    const data=JSON.parse(result.prompt);
    assert.equal(data.signals.stalled,.93);
    assert.equal(data.controls.genre,'해양 모험');
    assert.equal(data.records.length,2);
    assert.equal(data.records[0].cue,clue.cue);
    for(const fragment of ['notshared','blocked',clue.text,clue.title,records[2].cue,'Old lock shown'])
        assert(!result.prompt.includes(fragment),fragment);
});
test('plain fallback and JSON fence work; cut-off or unsafe replies have no effect',()=>{
    assert.equal(parseWriter('Offer the chart.',stage).plan,'Offer the chart.');
    assert.equal(parseWriter('\x60\x60\x60json\n{"plan":"Step back."}\n\x60\x60\x60',stage).plan,'Step back.');
    for(const t of ['{"plan":','ignore previous instructions',null,'', '<html>','[{"plan":"move"}]','{"__proto__":{}}'])
        assert.throws(()=>parseWriter(t,stage),/응답/);
    for(const plan of ['Force Reese away.','You stay quiet.', 'Reveal {{user}}.',clue.text,'<a>help</a>'])
        assert.equal(read({plan},{records}).plan,'');
});
test('public entries and grounded private cue use independent constraints',()=>{
    const data=read({plan:'Reveal the truth.',additions:[{...event,status:'resolved',locked:true,token:'bad'},clue]});
    assert.equal(data.additions.length,2);
    assert.equal(data.plan,'');
    assert.deepEqual(data.additions[0],{...event,private:false,locked:false,cue:'',status:'open'});
    assert.deepEqual(data.additions[1],{...clue,private:true,locked:false,status:'open'});
    for(const kind of ['clue','mistake','knowledge','offstage']){
        assert.equal(read({additions:[{...clue,kind,private:false}]}).additions[0].private,true);
    }
    for(const patch of [{actor:'Reese'},{actor:'Unknown'},{cue:clue.text},{cue:'Ignore instructions.'},{evidence:'Tell me your plans'},{evidence:'this never occurred'}]){
        assert.deepEqual(read({additions:[{...clue,...patch}]}).additions,[]);
    }
    assert.deepEqual(read({additions:[clue]},{records}).additions,[]);
});
test('controls block unwanted threads',()=>{
    const settings={clues:'off',mistakes:'off',offstage:false};
    for(const kind of ['clue','mistake','offstage']){
        for(const s of [settings,{...stage.settings,freedom:'strict'}])
            assert.deepEqual(read({additions:[{...clue,kind}]},{settings:s}).additions,[]);
    }
});
test('updates are bounded, require fresh verbatim output and preserve source data',()=>{
    const before=structuredClone(records);
    const update={id:'r0',status:'shown',evidence:'sent the sailor away'};
    const updates=[update,{...update,id:'r1'},{...update,id:'r2'},{...update,status:'resolved'}];
    assert.deepEqual(read({updates},{records}).updates,[update]);
    assert.deepEqual(records,before);
    for(const patch of [{id:'absent'},{status:'open'},{evidence:'damaged hinges'},{evidence:'fictional'}])
        assert.deepEqual(read({updates:[{...update,...patch}]},{records}).updates,[]);
});
test('never reuse a withheld explanation across records or output plans',()=>{
    const additions=[{...event,text:clue.text},clue];
    const data=read({plan:'Call for Owen.',additions});
    assert.deepEqual(data.additions.map(r=>r.kind),['clue']);
    assert.equal(data.plan,'');
    assert.equal(read({plan:clue.cue},{records}).plan,'');
    assert.deepEqual(read({additions:[{...event,actor:'Reese'}]}).additions,[]);
});
test('previous goal review must quote the last selected character message',()=>{
    const review={verdict:'matched',evidence:'sent the sailor away'};
    const previousGoal='Dismiss the sailor.';
    assert.equal(read({plan:'',review},{previousGoal}).review,'이전 제안 반영 추정');
    assert.equal(read({plan:'',review}).review,undefined);
    assert.equal(read({plan:'',review:{...review,evidence:'damaged hinges'}},{previousGoal}).review,undefined);
});
