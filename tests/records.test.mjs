import {test} from 'node:test';
import assert from 'node:assert/strict';
import {
    LEDGER, empty, editJournal, record, snapshot, read, resultLog, memoryFor, exportJournal, parseBackup,
} from '../ledger.js';
const actor='Ari',user='June';
const plan=(fields={})=>({actor,kind:'plan',title:'Private aim',text:'Unspoken motive',cue:'Check the lock.',trigger:'key',status:'open',horizon:'near',...fields});
const note=(fields={})=>({kind:'event',status:'open',title:'Cabin',text:'Cabin received a parcel.',...fields});
function fixture(){
    const j=empty();
    const c={chat:[],chatMetadata:{[LEDGER]:j},getCurrentChatId:()=>'room'};
    const write=r=>editJournal(j,snapshot(c.chat),r);
    const say=mes=>c.chat.push({mes,name:actor});
    const finish=(t={},analysis={})=>resultLog(j,read(c),{speaker:actor,...t},analysis,c.chat.at(-1).mes);
    const recall=(options={})=>memoryFor(read(c),{rows:c.chat.map(m=>({text:m.mes})),actor,user,...options});
    return {c,write,say,finish,recall};
}

test('private plans wait for a new, literal trigger and never appear as established events',()=>{
    const {write,say,recall}=fixture();
    assert.throws(()=>record(plan({actor:''})));
    say('Here is the key.');
    const r=write(plan({private:false}));
    assert.equal(r.private,true);
    assert.equal(recall().memory,'');
    say('A monkey.');
    assert(!recall().cueId);
    say('Use the KEY.');
    for(const params of [{actor:user},{actor:'Bo'},{allow:false},{settings:{freedom:'strict'}}]){
        assert.equal(recall(params).memory,'');
    }
    const view=recall();
    assert.equal(view.refs,0);
    assert.equal(view.cueId,r.id);
    assert.match(view.memory,/Check the lock/);
    assert.doesNotMatch(view.memory,/Private aim|Unspoken motive|key|Reference notes/);
});

test('plans reserve writer context alongside their public causes; long plans wait for five messages',()=>{
    const {write,say,recall}=fixture();
    const origin=write(note());
    const a=write(plan({link:origin.id,trigger:'비밀문'}));
    const b=write(plan({link:origin.id,horizon:'long',title:'Late',trigger:'기차',cue:'Raise the signal.'}));
    for(let i=0;i<22;i++)write(note({actor,title:'Duty '+i,locked:true}));
    for(let i=0;i<4;i++){say('기차가 온다.');assert(!recall().cueId);}
    say('기차를 멈춰!');
    const m=recall();
    assert.equal(m.cueId,b.id);
    assert.equal(m.records.length,16);
    assert.equal(m.refs,3);
    for(const id of [a.id,b.id,origin.id])assert(m.records.slice(0,8).some(r=>r.id===id));
    write({...origin,status:'resolved'});
    const closed=recall();
    assert(!closed.cueId);
    assert(closed.records.filter(r=>r.kind==='plan').every(r=>r.orphaned&&!r.link&&!r.trigger&&!r.cue));
});

test('plan revisions are branch-specific and cannot change scope, motive, source or horizon',()=>{
    const {c,write,say,finish,recall}=fixture();
    const origin=write(note());
    const r=write(plan({link:origin.id}));
    const update={id:r.id,actor:'Bo',title:'Invalid',text:'Invalid',link:'invalid',cue:'Signal the guard.',
        horizon:'near',trigger:'whistle',status:'open',evidence:'Found a whistle.'};
    const find=()=>read(c).records.find(x=>x.id===r.id);
    say('Found a whistle.');
    finish({writer:{updates:[update]}});
    for(const k of ['actor','title','text','link','horizon'])assert.equal(find()[k],r[k]);
    assert.equal(find().cue,update.cue);
    say('The whistle?');
    assert.match(recall().memory,/Signal the guard/);
    c.chat[0].swipe_id=1;
    assert.equal(find().cue,r.cue);
    c.chat[0].swipe_id=0;
    assert.equal(find().cue,update.cue);
    write({...find(),locked:true});
    say('A different idea.');
    finish({writer:{updates:[{id:r.id,status:'dropped',evidence:'different idea'}]}});
    assert.equal(find().status,'open');
    const j=parseBackup(JSON.stringify(exportJournal(c)),c);
    assert.equal(j.changes.at(-1).value.trigger,'whistle');
    assert.equal(j.changes.at(-1).value.locked,true);
});

test('pending updates block stale cues and causal references before commit but never mutate history',()=>{
    const {c,write,say,recall}=fixture();
    const cause=write(note());
    const r=write(plan({link:cause.id}));
    say('The cabin key.');
    assert.equal(recall().cueId,r.id);
    for(const status of ['open','shown','resolved','dropped']){
        const m=recall({updates:[{id:r.id,status}]});
        assert(!m.cueId);
        assert.doesNotMatch(m.memory,/Check the lock/);
    }
    const closed=recall({updates:[{id:cause.id,status:'resolved'}]});
    assert.equal(closed.refs,0);
    assert(!closed.cueId);
    assert.equal(recall().cueId,r.id);
    assert.equal(read(c).records.length,2);
    write({...cause,locked:true});
    assert.equal(recall({updates:[{id:cause.id,status:'resolved'}]}).cueId,r.id);
});

test('revised tactics use their own offer count but respect the global cooldown',()=>{
    const {write,say,finish,recall}=fixture();
    const r=write(plan({trigger:''}));
    for(let n=0;n<2;n++){
        say('New attempt.');
        assert.equal(recall().cueId,r.id);
        finish({cueId:r.id});
        for(let i=0;i<2;i++){
            say('Pause.');
            assert(!recall().cueId);
            finish();
        }
    }
    say('Tactic change.');
    assert(!recall().cueId);
    finish({writer:{updates:[{id:r.id,status:'open',horizon:'near',trigger:'',cue:'Test a different door.',evidence:'Tactic change.'}]}});
    say('Which door?');
    assert.match(recall().memory,/different door/);
});

test('knowledge stays with its actor; distinct observations can share a title',()=>{
    const {c,say,finish,recall}=fixture();
    const event=(text,evidence,who=actor)=>note({kind:'knowledge',title:'Observation',actor:who,text,evidence,cue:'Recheck the parcel.'});
    say('A second witness arrived.');
    finish({writer:{additions:[event('First','First witness'),event('Second','Second witness')]}});
    say('Third statement.');
    finish({writer:{additions:[event('Third','Second witness'),event('Other','Third witness','Bo')]}});
    assert.deepEqual(read(c).records.map(x=>x.text),['Second','First']);
    assert.equal(recall({actor:'Bo'}).records.length,0);
    assert.doesNotMatch(recall().memory,/First|Second|Third|Other/);
});

test('only the latest in-scope world note persists in the prompt; generated pins do not count twice',()=>{
    const {write,say,recall}=fixture();
    write(note({kind:'world',text:'Night.'}));
    write(note({kind:'world',text:'Morning.'}));
    write(note({kind:'world',text:'Somewhere else.',actor:'Bo'}));
    write(note({kind:'style',actor,title:'문체 표본 고정',text:'서술 중심 · 짧은 호흡',locked:true}));
    for(let i=0;i<15;i++)say('Time passes.');
    const m=recall();
    assert.equal(m.refs,1);
    assert.match(m.memory,/Morning/);
    assert.doesNotMatch(m.memory,/Night|else|짧은 호흡/);
    assert.equal(m.records.length,1);
});

test('analytics persist bounded diagnostic fields and sanitized voice only, with v1 backup support',()=>{
    const {c,say,finish}=fixture();
    const voiceProfile={version:1,samples:3,rhythm:'short clauses',dialogue:'narration-led'};
    const view={brief:'a'.repeat(210),calls:'기존 AI 1회',refs:2,tokens:197,extra:{initiative:.72,opportunity:1.1,drift:0,
        unrelated:'secret',rapport:.12},prompt:'private cue',raw:'secret'};
    say('An output.');
    finish({view,sensitive:true},{voiceProfile:{...voiceProfile,raw:'private note'}});
    const log=read(c).logs[0];
    assert.equal(log.brief.length,200);
    assert.equal(log.tokens,197);
    assert.equal(log.refs,2);
    assert.equal(log.calls,'기존 AI 1회');
    assert.deepEqual(log.extra,{initiative:.72,drift:0,rapport:.12});
    assert.deepEqual(log.voiceProfile,voiceProfile);
    const json=JSON.stringify(exportJournal(c));
    assert.doesNotMatch(json,/private note|secret|private cue|An output/);
    assert.deepEqual(parseBackup(json,c).logs[0],log);
    const backup=JSON.parse(json);
    backup.journal.logs=[{at:0,key:'start',actor,note:'legacy'}];
    const [old]=parseBackup(JSON.stringify(backup),c).logs;
    assert.equal(old.note,'legacy');
    assert.equal(old.voiceProfile,undefined);
    assert.equal(old.tokens,undefined);
});
