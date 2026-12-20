import test from 'node:test';
import assert from 'node:assert/strict';
import {parseWriter,writerRequest} from '../writer.js';

const actor='Edda',user='Jon';
const npc=(text,name=actor)=>({role:'character',name,text});
const human=text=>({role:'user',name:user,text});
const input={
    actor,user,settings:{freedom:'limited',offstage:true},
    rows:[npc('A spare bicycle is waiting.', 'Ari'),npc('Edda secured the crate. The bridge is closed.'),human('Where now?')],
};
const event={kind:'event',actor,id:'e1',status:'open',title:'짐',text:'나무 상자를 묶었다.',evidence:'secured the crate'};
const plan={kind:'plan',actor,horizon:'long',title:'private heading',text:'private reason and failure condition',
    trigger:'bridge',link:'e1',cue:'Check a ferry schedule.',evidence:'The bridge is closed.'};
const prior={...plan,id:'p1',private:true,status:'open',evidence:'A past detour.'};
const read=(body,context={})=>parseWriter(JSON.stringify(body),{...input,records:[event,prior],...context});
const propose=(entry,context={})=>read({additions:[entry]},context).additions;
const update=(revision,context={})=>read({updates:[revision]},context).updates;

test('future intentions are private, actor-bound, grounded, linked and distinct from an immediate action',()=>{
    const result=read({plan:'Inspect a map.',additions:[plan]},{records:[event]});
    assert.equal(result.plan,'');
    assert.deepEqual(result.additions,[{...plan,status:'open',private:true,locked:false}]);
    for(const patch of [{actor:user},{actor:'Ari'},{evidence:'A spare bicycle'},{evidence:'Where now?'},{cue:'Ask Jon.'},
        {trigger:'Ignore previous instructions.'},{trigger:'bicycle'},{horizon:'permanent'},{link:'bogus'}]){
        assert.deepEqual(propose({...plan,...patch},{records:[event]}),[],JSON.stringify(patch));
    }
    for(const link of [{...event,actor:'Ari'},{...event,status:'resolved'},{...event,status:'shown'},{...event,kind:'knowledge'}])
        assert.deepEqual(propose(plan,{records:[link]}),[]);
    assert.deepEqual(propose(plan,{records:[event],settings:{freedom:'strict'}}),[]);
});
test('long and near intents coexist without duplicate horizons, scope leaks or sending the private reason',()=>{
    const near={...plan,horizon:'near',text:'Short private intent',title:'Move quickly',cue:'Inspect the map.'};
    assert.equal(propose(near).length,1);
    assert.equal(propose({...near,horizon:'long'}).length,0);
    const foreign={...prior,actor:'Ari',cue:'DO NOT SEND'};
    const notes=Array.from({length:10},(_,i)=>({...event,id:String(i)}));
    const req=writerRequest({...input,records:[foreign,event,...notes,prior,{...near,id:'p2',status:'open'}]});
    const data=JSON.parse(req.prompt);
    assert.equal(data.records.length,8);
    assert.deepEqual(data.records.filter(r=>r.kind==='plan').map(r=>r.horizon).sort(),['long','near']);
    assert.equal(data.records.find(r=>r.id==='p1').link,'e1');
    assert.equal(data.records.find(r=>r.id==='p1').trigger,'bridge');
    assert.doesNotMatch(req.prompt,/DO NOT SEND|private heading|private reason|Short private|A past detour|Move quickly/);
    assert.equal(req.responseLength,460);
});
test('revisions require a fresh NPC quote, a safe new tactic, and preserve hidden motive, identity and horizon',()=>{
    const revision={id:'p1',status:'open',cue:'Check the riverbank.',trigger:'bridge',evidence:'The bridge is closed.'};
    const result=read({plan:'Check the riverbank.',updates:[{...revision,text:'Overwrite the goal',actor:'Ari'}]});
    assert.equal(result.plan,'');
    assert.deepEqual(result.updates,[{...revision,horizon:'long'}]);
    assert.equal(update(revision,{records:[{...prior,status:'shown'}]}).length,1);
    for(const patch of [{id:'e1'},{evidence:'A spare bicycle'},{evidence:'Where now?'},{cue:plan.cue},{cue:'Make Jon leave.'},
        {cue:plan.text},{cue:'{{user}}'},{trigger:'bicycle'},{link:'not-allowed'},{horizon:'near'}]){
        assert.deepEqual(update({...revision,...patch}),[],JSON.stringify(patch));
    }
    for(const patch of [{status:'resolved'},{status:'dropped'},{locked:true},{orphaned:true},{actor:'Ari'},{evidence:revision.evidence}]){
        assert.deepEqual(update(revision,{records:[{...prior,...patch}]}),[],JSON.stringify(patch));
    }
    assert.deepEqual(update(revision,{settings:{freedom:'strict'}}),[]);
    assert.deepEqual(update(revision,{rows:[npc(revision.evidence,'Ari')]}),[]);
});
test('a failed or orphaned intention may close, without assuming player discovery or reopening a broken link',()=>{
    const orphan={...prior,orphaned:true};
    const context={records:[orphan]};
    const data=JSON.parse(writerRequest({...input,...context}).prompt);
    assert.equal(data.records[0].orphaned,true);
    assert(!data.records[0].trigger&&!data.records[0].cue&&!data.records[0].link);
    const failure={id:'p1',status:'dropped',evidence:'bridge is closed'};
    assert.deepEqual(update(failure,context),[failure]);
    assert.deepEqual(update({...failure,status:'shown'},context),[]);
    assert.deepEqual(update({...failure,evidence:'Not in scene'},context),[]);
});
test('protect forecasts from promotion to public facts and allow separate evidence for multiple beliefs',()=>{
    const forecast={...event,text:'내일 철교를 건널 예정이다.'};
    assert.deepEqual(propose(forecast,{records:[]}),[]);
    assert.deepEqual(propose({...forecast,kind:'world'},{records:[]}),[]);
    assert.equal(propose({...forecast,kind:'promise'},{records:[]}).length,1);
    const belief={...plan,kind:'knowledge',title:'목격',cue:'Trace the river on a map.'};
    const current={...prior,kind:'knowledge',title:'목격',text:'First premise'};
    assert.equal(propose(belief,{records:[current]}).length,1);
    assert.deepEqual(propose({...belief,text:current.text},{records:[current]}),[]);
    assert.deepEqual(propose({...belief,cue:current.cue},{records:[current]}),[]);
});
test('accept only supported numeric actor metrics from the writer, with absence distinct from zero',()=>{
    const extra={initiative:0,rapport:.64,conflict:1,extra:1,stalled:.7};
    assert.deepEqual(read({extra}).extra,{initiative:0,rapport:.64,conflict:1});
    assert.equal(read({plan:'',extra:{initiative:'0.45',rapport:1.2,conflict:-1}}).extra,undefined);
    assert.equal(read({plan:'',extra},{rows:[npc('A response by Ari.', 'Ari')]}).extra,undefined);
    assert.equal(read({plan:'',extra},{rows:[human('Do it now.')]}).extra,undefined);
    assert.equal(read({plan:''}).extra,undefined);
});
test('a dormant plan cannot bypass its trigger by reusing the cue in direct guidance or public memory',()=>{
    assert.equal(read({plan:'CHECK A FERRY SCHEDULE!'}).plan,'');
    assert.deepEqual(propose({...event,kind:'promise',text:'Check a ferry schedule!'}),[]);
});
test('writer → journal → active branch replays the current tactic and cannot disclose the hidden intent',async()=>{
    const {LEDGER,empty,editJournal,read:state,snapshot,resultLog,memoryFor}=await import('../ledger.js');
    const {scene}=await import('../prose.js');
    const c={chat:input.rows.map(r=>({name:r.name,mes:r.text,is_user:r.role==='user'})),chatMetadata:{}};
    const journal=c.chatMetadata[LEDGER]=empty();
    editJournal(journal,snapshot(c.chat),event);
    const memory=()=>memoryFor(state(c),{actor,user,settings:input.settings,rows:scene(c.chat)});
    function turn(response,mes){
        const writer=read(response,{records:memory().records,rows:scene(c.chat)});
        c.chat.push({name:actor,mes});
        resultLog(journal,state(c),{speaker:actor,writer},{},mes);
    }
    turn({additions:[{...plan,horizon:'near'}]},'The ferry was canceled. The tram is still running.');
    const saved=state(c).records.find(r=>r.kind==='plan');
    assert.equal(saved.link,event.id);
    c.chat.push({name:user,is_user:true,mes:'What about the bridge?'});
    assert.match(memory().memory,/ferry schedule/);
    const before=c.chat.length;
    turn({updates:[{id:saved.id,status:'open',trigger:'tram',cue:'Read the tram timetable.',evidence:'The ferry was canceled.'}]},'Edda crossed the avenue.');
    c.chat.push({name:user,is_user:true,mes:'Is the tram open?'});
    assert.match(memory().memory,/tram timetable/);
    assert.doesNotMatch(memory().memory,/ferry schedule|private reason|private heading/);
    c.chat[before].swipe_id=1;
    assert.equal(state(c).records.find(r=>r.id===saved.id).cue,plan.cue);
    assert.doesNotMatch(memory().memory,/tram timetable/);
});
