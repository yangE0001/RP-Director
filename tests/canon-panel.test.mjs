import {test} from 'node:test';
import assert from 'node:assert/strict';
import {logDetail,miniPanel,guardWarning} from '../studio-panels.js';
import {studioSettings} from '../studio-settings.js';

const settings=studioSettings({enabled:true});
const sample={status:'conflict',reason:'death',scanned:24,matched:3,known:1,
    active:1,loaded:2,card:0,ambiguous:1,shared:true,held:true,filtered:2,delivery:'seen'};
const mini=(v,logs=[])=>miniPanel({},{logs,turns:5},settings,v,false);
test('continuity report separates source counts, instruction delivery, writer estimate and reply review',()=>{
    const html=logDetail({guard:sample,refs:0,extra:{conflict:0}});
    for(const value of ['설정 충돌 의심','사망 표현','자동 기록은 보류','스와이프','작가 AI 추정 · 출력 전',
        '로어북 검토 24건','활성 로어북 1건','미발동 2건','생사 명시 1건','공개 참조 0건','모호한 항목 1건',
        '조립된 프롬프트에서 보호 지침 확인','원문 전달 여부는 별도 확인','후보 2건 제외','기존 AI에도 보호 지침'])
        assert(html.includes(value),value);
    assert(html.indexOf('설정 충돌 의심')<html.indexOf('0.00'));
    assert.equal(guardWarning({status:'clear'}),'');
    assert.match(mini({guard:sample}),/설정 충돌 의심 · 자동 기록 보류/);
    assert.match(mini(null,[{guard:{...sample,status:'review'}}]),/설정 확인 필요/);
    assert.doesNotMatch(mini({guard:{...sample,status:'pending'}},[{guard:sample}]),/자동 기록 보류/);
});
test('unverified and partial results do not imply that the whole output is correct',()=>{
    const legacy=logDetail({extra:{conflict:0}});
    assert.match(legacy,/미검증/);assert.doesNotMatch(legacy,/0\.00|충돌 표현 미감지/);
    for(const status of ['unchecked','clear']){
        const html=logDetail({guard:{status,known:0,delivery:'missing',overflow:true},extra:{conflict:0}});
        assert.match(html,/생사 미검증/);
        assert.match(html,/예산을 초과/);
        assert.match(html,/보호 지침을 찾지 못했어/);
        assert.doesNotMatch(html,/0\.00|충돌 표현 미감지|기존 AI에도 보호 지침/);
    }
    assert.match(logDetail({guard:{status:'pending'},extra:{conflict:.75}}),/출력 대기.*0\.75/);
    assert.match(logDetail({guard:{status:'clear',known:2}}),/충돌 표현 미감지.*일부 한국어·영어 표현/);
});
test('malformed backup fields and raw lore are never rendered in a continuity notice',()=>{
    const unsafe='<img src=x onerror=alert(1)>',guard={...sample,status:'review',reason:unsafe,delivery:unsafe,
        scanned:unsafe,active:unsafe,loaded:-1,known:Infinity,raw:'PRIVATE NOTE',subject:'PRIVATE NAME'};
    for(const html of [logDetail({guard}),mini({guard})]){
        assert.match(html,/설정 확인 필요/);
        assert.doesNotMatch(html,/img src|PRIVATE|Infinity|-1건|undefined/);
    }
});

test('open current analysis follows actual receipt without replacing a history dialog',async t=>{
    const {mountStudio}=await import('../studio.js');
    const {LEDGER,snapshot}=await import('../ledger.js');
    const shadowNodes={};
    class El {
        events={};classList={toggle(){}};innerHTML='';open=false;
        addEventListener(k,f){this.events[k]=f;}
        append(){}
        attachShadow(){return shadow;}
        showModal(){this.open=true;}
        close(){this.open=false;this.events.close?.();}
        replaceChildren(){this.innerHTML='';}
        querySelector(k){return k==='#liveAnalysis'&&this.innerHTML.includes('id="liveAnalysis"')?live:null;}
        setAttribute(){}
    }
    const live=new El(),shadow=new El(),node=k=>shadowNodes[k]??=new El();
    live.querySelectorAll=()=>[{open:true}];
    shadow.querySelector=node;
    const old=globalThis.document;
    globalThis.document={body:new El(),createElement:()=>new El(),querySelector:()=>null};
    const chat=[{name:'Ada',mes:'There was a note.'}];
    const past={...snapshot(chat),actor:'Ada',guard:{status:'review',reason:'relationship'},brief:'기록',delivery:'확인'};
    const ctx=()=>({chat,name2:'Ada',getCurrentChatId:()=>42,chatMetadata:{[LEDGER]:{version:1,logs:[past],changes:[]}}});
    const v={guard:{status:'pending'}};
    const studio=mountStudio({ctx,latest:()=>v,options:()=>settings,skipped:()=>false});
    t.after(()=>{node('#desk').close();globalThis.document=old;});
    const click=act=>shadow.events.click({target:{closest:()=>({dataset:{act}})}});
    studio.open(true);
    click('latest');
    const modal=node('#modal');
    assert.match(modal.innerHTML,/출력 대기/);modal.scrollTop=45;
    v.guard=sample;studio.refresh();
    assert.match(live.innerHTML,/설정 충돌 의심/);assert.equal(modal.scrollTop,45);
    click('tab:7');
    assert.match(node('#shell').innerHTML,/Ada · 설정 확인 필요/);
    click('log:0');
    studio.refresh();
    assert.match(modal.innerHTML,/설정 확인 필요/);
    assert.doesNotMatch(modal.innerHTML,/설정 충돌 의심/);
});
