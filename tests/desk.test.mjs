import test from 'node:test';
import assert from 'node:assert/strict';
import {mountStudio} from '../studio.js';
import {studioSettings} from '../studio-settings.js';
import {createStore,editJournal,snapshot} from '../ledger.js';

class Element{
    constructor(){this.events={};this.classList={toggle(){}};this.open=false;this.innerHTML='';}
    addEventListener(type,handler){this.events[type]=handler;}
    replaceChildren(){this.innerHTML='';}
    append(el){this.child=el;}
    showModal(){this.open=true;}
    close(){this.open=false;this.events.close?.();}
    setAttribute(){}
    attachShadow(){return shadow;}
}
const shadow=new Element(), nodes={},parent=new Element();
shadow.querySelector=k=>nodes[k]??=new Element();
globalThis.document={body:new Element(),getElementById:()=>null,createElement:()=>new Element(),querySelector:()=>parent};
const click=act=>shadow.events.click({target:{closest:()=>({dataset:{act}})}});
const nextTick=()=>new Promise(res=>setImmediate(res));
test('studio shadow markup and real event callbacks across 8 tabs, private reveal, two rooms and mini panel',async t=>{
    const c={name1:'user',name2:'Pearl',chat:[{mes:'<b>Open the door</b><div class="status">NEVER</div>',name:'Pearl'}],chatMetadata:{},
        saveMetadata:async()=>{},getCurrentChatId:()=>'<img src=x onerror=bad>'};
    const ctx=()=>c,store=createStore(ctx);
    let settings=studioSettings({enabled:true});
    await store.write(c,j=>editJournal(j,snapshot(c.chat),{kind:'clue',title:'TOPSECRET',text:'HIDDEN',status:'open'}));
    const desk=mountStudio({ctx,store,latest:()=>null,options:()=>settings,profile:()=>({notes:['trial']}),
        setOption:async(k,v)=>{settings[k]=v;return true;},busy:()=>false,skipped:()=>false});
    desk.open(false);
    let stopped=0;
    for(const evt of ['keydown','keyup'])shadow.events[evt]({stopPropagation(){stopped++;}});
    assert.equal(stopped,2);
    t.after(()=>nodes['#desk'].close());
    const shell=()=>nodes['#shell'].innerHTML,detail=()=>nodes['#modal'].innerHTML;
    assert(shell().includes('Open the door'));
    assert(!shell().includes('NEVER'));
    assert(shell().includes('&lt;img'));
    for(const [i,title] of ['감독실','등장인물','서사 기록','세계 관리','비공개 연출','문체 관리','감독 설정','분석 로그'].entries()){
        click('menu');assert(detail().includes(title));
        click('tab:'+i);await nextTick();
        assert(shell().includes('<h1>'+title+'</h1>'),title);
        assert(!/<img |undefined|TOPSECRET|HIDDEN/.test(shell()));
    }
    click('tab:4');click('reveal');click('confirm');await nextTick();
    assert(shell().includes('TOPSECRET'));
    click('record:0');assert(detail().includes('HIDDEN'));
    click('dismiss');assert(!detail().includes('HIDDEN'));click('tab:0');click('tab:4');
    assert(!shell().includes('TOPSECRET'));
    click('set:enabled');await nextTick();assert(!settings.enabled);
    click('mini');assert(shell().includes('한 턴 생략'));
    c.chatMetadata={};c.chat=[];desk.refresh(true);click('tab:0');
    assert(!shell().includes('Open the door'));
    click('close');assert(!nodes['#desk'].open);
    parent.child.onclick();assert(shell().includes('한 턴 생략'));
});
