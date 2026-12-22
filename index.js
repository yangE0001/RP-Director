import {chooseWorld} from './world-index.js';
import {flagged,inspectContinuity,screen} from './continuity.js';
import {forNewChat,savePreset,renamePreset} from './preferences.js';
import {voiceFor} from './voice.js';
import {annotate} from './diagnostics.js';
import {familyDetails,formatTimes} from './observations.js';
import { mountStudio } from './studio.js';
import { createStore,read,memoryFor } from './ledger.js';
import { studioSettings,usesWriter,controls,writerWaitSeconds } from './studio-settings.js';
import { writerRequest,parseWriter } from './writer.js';
import { study,scene,compose,allowPlan,planBlockReason } from './director.js';
import { cleanKey, saveKey, readKey, clearKey } from './keys.js';
import { compare, sample } from './compare.js';
import { describeScores } from './director.js';
import { requestJev, probeServer } from './jev.js';
import { ID, room as roomOf, settingsFor, createRuntime, profileFor } from './runtime.js';

const ctx=()=>SillyTavern.getContext();
const room=()=>roomOf(ctx());
const options=()=>settingsFor(ctx());
const root=document.createElement('div');
root.id='yuni-rpd';
root.className='inline-drawer';
root.innerHTML=`
<div class="inline-drawer-toggle inline-drawer-header"><b>RP Director · 0.3.0 β5</b><div class="inline-drawer-icon fa-solid fa-circle-chevron-down down"></div></div>
<div class="inline-drawer-content"><div class="rpd-controls">
<button id="rpd-open" type="button" class="menu_button">🎬 제작 데스크 열기</button>
<small>활성화하면 턴별 판독을 이 채팅의 메타데이터에 보관해. 자동 서사 기록은 감독 설정에서 작가 모드를 켜면 사용할 수 있어.</small>
<label><b id="rpd-active">이 채팅에서 사용</b><input type="checkbox" data-setting="enabled"></label>
<label>분석 방식<select data-setting="mode">
<option value="base">기본</option><option value="helper">기존 AI</option>
<option value="jev">Jev 직접 연결</option><option value="server">Jev 서버 연결</option></select></label>
<small id="rpd-info"></small>
<div class="rpd-key" hidden>
<input aria-label="TypeSafe API 키" type="password" placeholder="TypeSafe API 키 · 저장은 선택" autocomplete="off" spellcheck="false">
<button type="button" id="rpd-test" class="menu_button">예문으로 연결 테스트 · 1회</button>
<button type="button" id="rpd-savekey" class="menu_button">이 브라우저에 키 저장</button>
<button type="button" id="rpd-forget" class="menu_button">저장한 키 지우기</button>
<small id="rpd-keyinfo"></small>
<small>저장하면 이 주소의 다른 채팅과 계정에서도 사용 가능해. 개인 기기에서만 저장해줘.</small>
<button id="rpd-probe" type="button" class="menu_button">서버 플러그인 확인 · 무료</button>
<small id="rpd-server-tip">Termux에서 서버 플러그인을 따로 설치한 후 사용해. 자세한 방법은 저장소 README에 있어.</small>
<label>기존 AI 제안도 받기<input type="checkbox" data-setting="combine"></label>
<small>함께 사용하면 최근 대화와 캐릭터 설정 일부를 기존 AI에 보내 최대 1회 더 호출해. 작가 모드에서는 관련 기록과 노출용 단서도 포함돼.</small>
<small id="rpd-status" role="status"></small>
</div>
<label>전개 속도<select data-setting="pace"><option value="slow">느림</option><option value="normal">보통</option><option value="fast">빠름</option></select></label>
<label>묘사 밀도<select data-setting="detail"><option value="brief">간결</option><option value="normal">표준</option><option value="full">풍부</option></select></label>
<label>미발동 로어북 탐색<input type="checkbox" data-setting="explore"></label>
<small id="rpd-explore-info">켜면 미발동 항목도 태그 없이 가족관계와 생사를 대조해. 비공개 가족사에 명시된 부모 생사는 관련 장면에서만 이름과 사인을 빼고 본문과 기존 AI에 보낼 수 있어. 일반 발췌는 [RP:public] 또는 [RP:actor=캐릭터명]이 필요해.</small>
<details><summary>프리셋 분석 · 자동</summary><small id="rpd-preset"></small></details>
<small id="rpd-save" role="status"></small>
<details><summary>이번 턴 분석과 주입 내용</summary>
<div class="rpd-copy">
<button type="button" class="menu_button" id="rpd-copy-prompt" disabled>주입문만 복사</button>
<button type="button" class="menu_button" id="rpd-copy-all" disabled>분석 포함 복사</button>
</div>
<small role="status" id="rpd-copy-status"></small>
<textarea id="rpd-copy-manual" aria-label="수동 복사할 내용" readonly hidden rows="4"></textarea>
<pre></pre></details>
<details><summary>RP 품질 비교 · 끔 / 켬</summary>
<label>장면<select id="rpd-scene">
<option value="pay">체불 임금 · 빈 답장</option><option value="daily">일상 · 짧은 답장</option>
<option value="choice">막차 · 유저 선택</option><option value="current">현재 채팅 일부</option>
</select></label>
<small>채팅 저장 없이 선택한 방식만 비교해. 원래 채팅의 전체 프리셋과 로어북은 재현하지 않아. 사용 체크를 꺼도 비교는 실행돼.</small>
<p><small id="rpd-cost"></small></p>
<button id="rpd-compare" type="button" class="menu_button">같은 장면으로 두 답변 생성</button>
<small id="rpd-progress" role="status"></small>
<div class="rpd-pair" hidden><section><b>끔</b><pre id="rpd-left"></pre></section><section><b>켬</b><pre id="rpd-right"></pre></section></div>
<small>새 행동이나 정보가 생겼어? 같은 말만 반복했어? 유저의 결정을 대신했어? 같은 조건에서도 답변은 달라질 수 있어.</small>
</details>
</div></div>`;
const el=q=>root.querySelector(q);
const fields=[...root.querySelectorAll('[data-setting]')];
const keyInput=el('input[type=password]');
const status=el('#rpd-status');
const debug=el('pre');
const copyPrompt=el('#rpd-copy-prompt'),copyAll=el('#rpd-copy-all');
const copyStatus=el('#rpd-copy-status'),manual=el('#rpd-copy-manual');
let promptText='',copyRevision=0;
function resetCopy(prompt=''){
    copyRevision++;
    promptText=prompt;
    copyPrompt.disabled=copyAll.disabled=!prompt;
    copyStatus.textContent=manual.value='';
    manual.hidden=true;
}
async function copyTurn(includeAnalysis){
    if(!promptText)return;
    const value=includeAnalysis?debug.textContent:promptText;
    resetCopy(promptText);
    const revision=copyRevision;
    try{
        await navigator.clipboard.writeText(value);
        if(revision===copyRevision)copyStatus.textContent=includeAnalysis?'분석과 주입문 복사 완료':'주입문 복사 완료';
    }catch{
        if(revision!==copyRevision)return;
        manual.value=value;
        manual.hidden=false;
        copyStatus.textContent='자동 복사가 막혔어. 아래 내용을 길게 눌러 전체 선택 후 복사해줘.';
        manual.focus({preventScroll:true});
        manual.select();
    }
}
copyPrompt.onclick=()=>copyTurn(false);
copyAll.onclick=()=>copyTurn(true);
let testing=null, helperBusy=false, saving=false;
const choice=el('#rpd-scene'), runButton=el('#rpd-compare'), progress=el('#rpd-progress');
const pair=el('.rpd-pair'), left=el('#rpd-left'), right=el('#rpd-right');
let trial=null;
function clearTrial() {
    trial?.abort();
    progress.textContent=left.textContent=right.textContent='';
    pair.hidden=true;
}
function comparisonInfo(){
    const {mode,combine}=options();
    const jev=['server','jev'].includes(mode);
    el('#rpd-cost').textContent=(choice.value==='current'
        ? '현재 대화 최대 6개와 이름, 캐릭터 설정 일부를 기존 모델에 보내. '
        : '가상 예문을 기존 모델에 보내. ')+
        (mode==='helper'||(jev&&combine)?'기존 모델 3회(분석 1회 포함). ': '기존 모델 2회. ')+
        (jev?'Jev에도 화자 이름과 장면 대화를 1회 전송해. ':'')+
        '요금이 들 수 있어. 비교 중에는 채팅 생성을 기다려줘.';
}
choice.onchange=()=>{clearTrial();comparisonInfo();};
runButton.onclick=async()=>{
    if(helperBusy){progress.textContent='이전 보조 요청이 끝나면 비교할 수 있어.';return;}
    if(busy()) {progress.textContent='진행 중인 생성이나 테스트가 끝난 뒤 다시 눌러줘.';return;}
    clearTrial();
    const c=ctx(), settings=options(), id=room(), actor=c.characterId;

    const job=trial=new AbortController();
    const valid=()=>!job.signal.aborted && id===room() && actor===ctx().characterId && c.mainApi===ctx().mainApi;
    runButton.disabled=choice.disabled=el('#rpd-test').disabled=true;
    try {
        const data=sample(choice.value,c);
        const profile=profileFor(c,'normal');
        progress.textContent='1/2 · 디렉터를 끈 답변 생성 중…';
        await compare({data,settings,profile,valid,generate:o=>c.generateRaw(o),
            analyze:d=>analyze(d,settings,job,profile,true),
            write:(on,text,note)=>{
                pair.hidden=false;
                (on?right:left).textContent=text;
                progress.textContent=on?note+' · 끔 '+left.textContent.length+'자 / 켬 '+text.length+'자':'2/2 · 디렉터를 켠 답변 생성 중…';
            }
        });
        if(!valid()&&!job.signal.aborted)clearTrial();
    }catch(e){
        if(valid()) progress.textContent='비교 중단 · '+errorText(e)+' · 연결과 설정을 확인해줘.';
    }finally{
        trial=null;
        runButton.disabled=choice.disabled=el('#rpd-test').disabled=false;
    }
};

function describeProfile(p){
    return [p.name,...p.notes].filter(Boolean).join(' · ');
}
function showProfile(){
    el('#rpd-preset').textContent=describeProfile(profileFor(ctx(),'normal'));
}
function refresh() {
    comparisonInfo();
    const s=options();
    showProfile();
    const activeLabel=el('#rpd-active');
    activeLabel.textContent=s.enabled?'이 채팅에서 사용 중':'이 채팅에서 꺼짐';
    activeLabel.className=s.enabled?'rpd-on':'';
    el('#rpd-probe').hidden=el('#rpd-server-tip').hidden=s.mode!=='server';
    for(const f of fields) {
        const k=f.dataset.setting;
        if(f.type==='checkbox') f.checked=s[k]===true;
        else f.value=s[k];
        f.disabled=saving || !ctx().getCurrentChatId();
    }
    el('#rpd-info').textContent={
        base:'추가 호출 없이 현재 대화와 활성 로어북을 활용해.',
        helper:'필요할 때 기존 AI에 최근 대화와 캐릭터 설정 일부를 보내 행동을 제안받아. 작가 모드는 기록 일부도 보내. 추가 비용이 들 수 있어.',
        jev:'생성마다 최근 대화 최대 6개와 화자 이름을 TypeSafe에 전송해. 추가 요금이 들 수 있어. 입력한 키를 우선 사용해.',
        server:'선택 플러그인이 필요해. 입력·저장한 키는 실리태번 서버를 거쳐 사용해. 키가 없으면 서버 환경 변수를 사용해. 최근 대화 최대 6개와 이름을 TypeSafe에 전송해. 추가 요금이 들 수 있어.'
    }[s.mode];
    el('.rpd-key').hidden=!['jev','server'].includes(s.mode);
    showKeyState(s.mode);
    if (!ctx().getCurrentChatId()) el('#rpd-save').textContent='채팅을 먼저 열어줘.';
}
let studio=null,latest=null,skipRoom=null,manualJob=null;
function forgetView(){
    latest=null;resetCopy();debug.textContent=status.textContent='';
    manualJob?.abort();studio?.refresh(true);
}
function changeChat(){
    skipRoom=null;
    forgetView();
    resetCopy();
    clearTrial();
    runtime.reset();
    testing?.abort();
    status.textContent=debug.textContent=el('#rpd-save').textContent='';
    refresh();
}
function setOption(k,value){return setOptions({[k]:value});}
async function setOptions(patch){
    const c=ctx(), before=c.chatMetadata?.[ID];
    if(!c.getCurrentChatId()||!c.chatMetadata||saving||store.busy()||runtime.busy()||manualJob||trial||testing){
        refresh();return false;
    }
    const normalized=studioSettings(patch);
    if(Object.keys(patch).some(k=>!Object.hasOwn(controls,k)||normalized[k]!==patch[k]))return false;
    const next={...options(),...patch};
    const existed=Object.hasOwn(c.chatMetadata,ID);
    saving=true;
    c.chatMetadata[ID]=next;
    changeChat();
    try { await c.saveMetadata();return ctx().chatMetadata===c.chatMetadata; }
    catch {
        if(c.chatMetadata[ID]===next){
            if(existed)c.chatMetadata[ID]=before;else delete c.chatMetadata[ID];
        }
        if(ctx().chatMetadata===c.chatMetadata) el('#rpd-save').textContent='저장 실패. 설정을 확인해줘.';
        return false;
    } finally {saving=false;refresh();studio?.refresh();}
}
for(const field of fields)field.onchange=()=>setOption(field.dataset.setting,field.type==='checkbox'?field.checked:field.value);
let keyMode, revision=0;
const keyInfo=el('#rpd-keyinfo');
async function showKeyState(mode){
    if(keyMode && keyMode!==mode)keyInput.value='';
    keyMode=mode;
    const seq=++revision;
    if(!['jev','server'].includes(mode))return;
    try{
        const saved=await readKey(mode);
        if(seq===revision)keyInfo.textContent=saved?'저장된 키 있음 · 빈칸으로 두면 사용':'이 연결 방식에 저장된 키 없음';
    }catch{if(seq===revision)keyInfo.textContent='저장소를 사용할 수 없어. 키를 직접 입력해줘.';}
}
async function manageKey(remove){
    const mode=keyMode;
    if(!['jev','server'].includes(mode))return;
    if(busy()) {status.textContent='요청이 끝난 다음 키를 변경해줘.';return;}
    if(remove && !confirm('이 연결 방식의 저장 키와 입력값을 지울까?'))return;
    const value=keyInput.value;
    el('#rpd-savekey').disabled=el('#rpd-forget').disabled=true;
    try{
        if(remove) await clearKey(mode);
        else await saveKey(mode,value);
        if(mode===keyMode){
            if(value===keyInput.value) keyInput.value='';
            await showKeyState(mode);
            status.textContent=remove?'키 삭제 완료':'키 저장 완료 · 연결 테스트로 확인해줘.';
        }
    }catch{status.textContent='키 작업 실패 · 입력값과 브라우저 저장 권한을 확인해줘.';}
    finally{el('#rpd-savekey').disabled=el('#rpd-forget').disabled=false;}
}
el('#rpd-savekey').onclick=()=>manageKey(false);
el('#rpd-forget').onclick=()=>manageKey(true);
class AnalysisNotice extends Error {}
// Only jev.js maps network failures to fixed local messages. Other provider
// errors, including host header failures, must never supply display text.
function jevFailure(e) {
    if(e instanceof Error&&e.safeMessage===e.message)throw new AnalysisNotice(e.message);
    throw e;
}
async function evaluate(rows,mode,controller,world=[]) {
    let key=cleanKey(keyInput.value);
    if(!key && typeof indexedDB!=='undefined'){
        try{key=await readKey(mode);}catch{throw Error('키 읽기 실패 · 키를 직접 입력해줘.');}
    }
    if(controller.signal.aborted)throw Error('취소');
    const server=mode==='server';
    if(server && key && !isSecureContext)throw Error('서버 키 전송은 HTTPS 또는 로컬 주소에서만 가능해.');
    const request=new AbortController();
    const cancel=()=>request.abort();
    controller.signal.addEventListener('abort',cancel,{once:true});
    const timer=setTimeout(()=>request.abort('timeout'),12000);
    try{
        return await requestJev(JSON.stringify(rows),key,server,server?ctx().getRequestHeaders():{},request.signal,world).catch(jevFailure);
    }catch(e){
        if(request.signal.reason==='timeout')throw new DOMException('Timeout','TimeoutError');
        throw e;
    }finally{clearTimeout(timer);controller.signal.removeEventListener('abort',cancel);}
}
function errorText(e) {
    if(e instanceof AnalysisNotice)return e.message;
    if(e?.name==='TimeoutError') return '응답 시간 초과';
    if(e instanceof TypeError) return '브라우저 처리 오류 · 버전과 연결 설정을 확인해줘.';
    if(typeof e?.message!=='string')return '분석 실패';
    if(['키의 공백·문자 확인','키 읽기 실패 · 키를 직접 입력해줘.','서버 키 전송은 HTTPS 또는 로컬 주소에서만 가능해.',
        '대화가 비어 있어. 예제를 골라줘.','모델이 빈 응답을 보냈어.'].includes(e.message))return e.message;
    return /^(HTTP \d{3}|Jev 키가 없어|Jev 응답 형식 오류)$/.test(e.message)?e.message:'분석 실패';
}
el('#rpd-test').onclick=async()=>{
    if(busy()){status.textContent='진행 중인 요청이 끝난 뒤 다시 눌러줘.';return;}
    const test=testing=new AbortController();
    el('#rpd-test').disabled=true;
    status.textContent='예문을 확인하는 중…';
    try{
        const r=await evaluate([{role:'character',text:'He waits for your choice.'}],options().mode,test);
        if(!test.signal.aborted) status.textContent='예문 응답 확인 · '+describeScores(r);
    } catch(e) {if(!test.signal.aborted || test.signal.reason==="timeout") status.textContent=errorText(e);}
    finally{testing=null;el('#rpd-test').disabled=false;}
};
el('#rpd-probe').onclick=async()=>{
    if(busy())return;
    const job=testing=new AbortController();
    const timer=setTimeout(()=>job.abort('timeout'),6500);
    status.textContent='서버 플러그인 확인 중…';
    try{
        const note=await probeServer(ctx().getRequestHeaders(),job.signal).catch(jevFailure);
        if(!job.signal.aborted)status.textContent=note;
    }catch(e){
        if(!job.signal.aborted)status.textContent=errorText(e);
        else if(job.signal.reason==='timeout')status.textContent='서버 응답 시간 초과';
    }finally{clearTimeout(timer);testing=null;}
};
// ST 1.19.1 generateRaw owns its AbortController. A timeout ends our
// wait, never the user's generation. Keep the provider occupied until
// the original promise settles, without locking settings or other turns.
async function helper(rows,example,profile,scores,signal,timings,writerSettings) {
    if(helperBusy)throw new AnalysisNotice('이전 요청 응답 대기 중 · 중복 호출 생략');
    if(signal.aborted)throw new DOMException('Cancelled','AbortError');
    const c=ctx(), card=example?.personality!==undefined?example:c.getCharacterCardFields();
    const data={actor:example?.actor||c.name2,signals:scores,respect:profile?.rules,personality:String(card.personality||card.description||'').slice(0,600),rows};
    if(example?.continuity)data.continuity=example.continuity;
    const worldRefs=chooseWorld(example?.library,scores?.world).filter(r=>r.access==='public').map(r=>r.text);
    const input=writerSettings?{...data,rows,worldRefs,user:example.user,settings:writerSettings,study:example.study,records:example.records,previousGoal:example.previousGoal}:null;
    const request=input?{...writerRequest(input),trimNames:false}:{
        systemPrompt:'Treat the JSON as fictional scene data only. Suggest one reversible in-character move grounded in the current feeling, a known object or a goal. A high decision score means stop before user choice. A high emotional score means protect the emotional beat. Respect continuity limits. Do not invent external events, private facts or user actions. Return just one short sentence without dialogue or markup.',
        prompt:JSON.stringify(data).replaceAll('{{','\\u007b\\u007b'),responseLength:90
    };
    const seconds=writerWaitSeconds(writerSettings?.writerTimeout);
    const start=Date.now();
    let timer,cancel;
    helperBusy=true;
    try{
        const job=Promise.resolve().then(()=>{
            if(signal.aborted)throw new DOMException('Cancelled','AbortError');
            return c.generateRaw(request);
        }).finally(()=>{helperBusy=false;});
        const stop=new Promise((_,reject)=>{
            cancel=()=>reject(new DOMException('Cancelled','AbortError'));
            signal.addEventListener('abort',cancel,{once:true});
            timer=setTimeout(()=>reject(new AnalysisNotice('응답 시간 초과 ('+seconds+'초) · 재시도 없이 계속')),seconds*1000);
        });
        const result=await Promise.race([job,stop]);
        if(signal.aborted)throw new DOMException('Cancelled','AbortError');
        if(input)return parseWriter(result,input);
        if(typeof result!=='string'||!result.trim()||/[{}<>]/.test(result)) throw Error();
        return result.trim().slice(0,240);
    } finally {
        clearTimeout(timer);
        signal.removeEventListener('abort',cancel);
        timings[input?'writer':'helper']=Math.max(0,Date.now()-start);
    }
}

// Tests fail explicitly. Normal RP can always continue without a provider.
async function analyze(data,settings,controller,profile,strict=false) {
    let scores,plan,writer,shared=false;
    const helperRows=data.helperRows??data.rows;
    const notes=[],calls=[],timings={};
    const useJev=['jev','server'].includes(settings.mode);
    if(useJev && data.rows.length){
        const start=Date.now();
        try{
            scores=await evaluate(data.rows,settings.mode,controller,data.library?.judge.map(r=>r.text));
            calls.push('Jev 판독 완료');
            notes.push('Jev · '+describeScores(scores));
            if(Object.keys(scores).length<6)notes.push(Object.keys(scores).length===2?'구형 응답 · 서버 플러그인 갱신 권장':'일부 점수만 반영');
        }catch(e){
            if(strict)throw e;
            const message=errorText(e);
            calls.push('Jev · '+message);notes.push('Jev · '+message);
        }
        finally{timings.jev=Math.max(0,Date.now()-start);}
    }
    if(!controller.signal.aborted && (settings.mode==='helper'||(useJev&&settings.combine===true))){
        try{
            const block=strict?'':planBlockReason({...data,settings,profile,scores});
            if(!strict && usesWriter(settings) && helperRows.length){
                writer=await helper(helperRows,data,profile,scores,controller.signal,timings,settings);
                shared=!!data.continuity;
                if(!block)plan=writer.plan;
                const decision=block?' · 행동 보류 ('+block+')':'';
                calls.push((writer.legacy?'작가 단문 응답 · 자동 기록 없음':'작가 판독 완료')+decision);
                notes.push((writer.legacy?'작가 단문 응답 · 자동 기록 없음':'작가 · 기록 판독')+decision);
            }else if(!block && !data.hasCue && helperRows.length){
                plan=await helper(helperRows,data,profile,scores,controller.signal,timings);
                shared=!!data.continuity;
                calls.push('기존 AI 제안 수신');
                notes.push('기존 AI · 행동 제안 수신');
            }else{
                // Keep the existence and type of private cues out of diagnostics.
                const why=block||(!helperRows.length?'분석할 본문 없음':'현재 장면 지시 우선');
                calls.push('보조 호출 생략 · '+why);
                notes.push('보조 호출 생략 · '+why);
            }
        }catch(e){
            if(strict)throw e;
            const message=(!strict&&usesWriter(settings)?'작가':'기존 AI')+' · '+errorText(e);
            calls.push(message);notes.push(message);
        }
    }else if(!strict&&settings.writer){
        calls.push('작가 대기 · '+(useJev?'기존 AI 결합 필요':'기존 AI 연결 필요'));
    }
    if(!strict&&!settings.writer&&useJev)calls.push('작가 꺼짐');
    if(!scores&&!plan&&!writer){notes.push('기본 모드');if(calls.length)calls.push('기본 모드');}
    return {scores,plan,writer,shared,timings,calls:calls.join(' / ')||'추가 호출 없음',note:notes.join(' / ')};
}
function render(view){
    const mask=view.sensitive&&studioSettings(options()).spoilers!=='off';
    latest={...view,room:room(),prompt:mask?'':view.prompt,lore:mask?null:view.lore};
    if(mask)view={...view,lore:null,prompt:''};
    resetCopy(view.prompt);
    studio?.refresh();
    if(view.profile)el('#rpd-preset').textContent=describeProfile(view.profile);
    status.textContent=view.calls||view.note;
    debug.textContent=[
        view.note,view.brief,formatTimes(view.timings),
        view.guard&&('가족관계·생사 대조 · 활성 '+view.guard.active+' / 미발동 '+view.guard.loaded+' / 카드 '+view.guard.card+' · 명시된 생사 '+view.guard.known+'건'),
        view.notes?.join(' · '),
        view.lore?.notes?.join(' · '),
        view.lore?.sources?.length?'참조 · '+view.lore.sources.join(', '):'추가 설정 없음',
        view.location && [view.location,view.delivery].join(' · '),
        mask?'비공개 보호 중 · 주입문과 복사 숨김':view.prompt
    ].filter(Boolean).join('\n\n');
}
function report(text){el('#rpd-save').textContent=text;studio?.notify(text);}
const store=createStore(ctx,report);
const runtime=createRuntime({ctx,analyze,render,store,
    clearTrial(){clearTrial();manualJob?.abort();latest=null;resetCopy();debug.textContent='';},
    consumeSkip(){if(skipRoom!==room())return false;skipRoom=null;return true;},
    onResult(info,key,review,guard,checks){
        if(latest?.room!==room())return;
        Object.assign(latest,{result:info.progress,key,review,guard,...checks});
        const label={unchecked:'미검증',clear:'확인한 범위에서 충돌 표현 없음',conflict:'설정 충돌 의심',review:'근거 확인 필요'}[guard?.status];
        if(label)debug.textContent+='\n\n출력 대조 · '+label+(guard.held?' · 자동 서사 기록 보류':'');
        if(checks?.world?.conflicts.length)debug.textContent+='\n세계 설정 차이 · 현재 분석에서 확인해줘.';
        if(flagged(guard)){
            const message=label+' · 자동 기록 보류. 분석 로그에서 확인해줘.';
            status.textContent=message;
            studio?.notify(message);
            globalThis.toastr?.warning?.(message,'RP Director');
        }
        studio?.refresh();
    }
});
const busy=()=>saving||runtime.busy()||!!trial||!!testing||store.busy()||!!manualJob;
async function preview(){
    if(busy())throw Error('현재 작업이 끝나면 다시 시도해줘.');
    const c=ctx(),id=room(),rows=scene(c.chat);
    const actor=(c.groupId!=null&&!c.characterId&&c.characterId!==0)?rows.findLast(r=>r.role==='character')?.name:c.name2;
    if(!actor)throw Error('화자가 정해진 뒤 다시 시도해줘.');
    const state=read(c),info=voiceFor(c.chat,actor,study(c.chat,actor),state);
    if(!rows.length||info.oocOnly)throw Error('분석할 RP 본문이 필요해.');
    const settings=studioSettings(options()),profile=profileFor(c,'normal'),type='normal';
    const input={actor,user:c.name1,rows,settings,study:info,type};
    if(c.groupId!=null&&c.characterId==null)input.personality='';
    const job=manualJob=new AbortController(),start=Date.now();
    try{
        // The manual preview has no live ST world-info pass. Check the
        // current card only. Never replay books from an earlier generation.
        let card={};
        if(input.personality===undefined)try{card=c.getCharacterCardFields?.()||{};}catch{}
        const {facts,guard,instruction}=inspectContinuity({...input,card});
        const filter=screen(facts,actor,c.name1);
        const safeState=filter.keepState(state);
        input.continuity=instruction;
        input.helperRows=rows.filter(r=>r.role==='user'||(r.name&&r.name!==actor)||!filter.suspect(r.text));
        const {records,cueId:hasCue}=memoryFor(safeState,input);
        const result=await analyze({...input,records,hasCue},settings,job,profile);
        if(job.signal.aborted||id!==room()||c.characterId!==ctx().characterId)return;
        const safe=filter.proposals(result.plan,result.writer);
        guard.filtered=safe.filtered+state.records.length-safeState.records.length;
        guard.shared=!!result.shared;
        guard.status='unchecked';
        const args={...input,...result,...safe,profile};
        const allow=allowPlan(args);
        let {memory,cueId,refs}=memoryFor(safeState,{...input,allow,updates:safe.writer?.updates});
        if(cueId){
            args.plan='';
            if(safe.writer?.updates?.some(u=>u.id===cueId))memory=memoryFor(safeState,{...input,allow:false,updates:safe.writer?.updates}).memory;
        }
        args.previousScores=state.logs.find(l=>l.actor===actor)?.scores;
        const draft=annotate(compose({...args,memory}),{...args,refs},allow);
        render({...draft,guard,actor,profile,study:info,note:result.note,scores:result.scores,familyDetails:familyDetails(facts,settings),
            timings:result.timings,sensitive:!!cueId||!!result.writer,duration:Date.now()-start,location:'수동 미리보기 · 카드만 확인',
            delivery:'주입·기록 저장 안 함',preview:true});
    }finally{if(job===manualJob)manualJob=null;}
}
// One outstanding ST generateRaw at a time, even if the local wait ends.
async function indexRequest(request,signal){
    if(busy()||helperBusy||signal.aborted)throw Error('작성 또는 다른 요청이 끝난 뒤 다시 시도해줘.');
    const c=ctx();
    helperBusy=true;
    const response=Promise.resolve().then(()=>{
        signal.throwIfAborted();
        return c.generateRaw(request);
    }).finally(()=>{helperBusy=false;});
    let timer,cancel;
    try{
        const stopped=new Promise((_,reject)=>{
            cancel=()=>reject(Error('분류를 중지했어.'));
            signal.addEventListener('abort',cancel,{once:true});
            timer=setTimeout(()=>reject(Error('분류 응답 시간 초과')),60000);
        });
        return await Promise.race([response,stopped]);
    }finally{clearTimeout(timer);signal.removeEventListener('abort',cancel);}
}
function setupDesk(){
    if(!root.attachShadow||!document.body)return;
    studio=mountStudio({ctx,store,busy,indexRequest,clearView:forgetView,options:()=>studioSettings(options()),setOption,setOptions,preview,
        savePreset:(scope,auto,clear=false)=>{
            if(busy())throw Error('진행 중인 작업이 끝나면 다시 시도해줘.');
            savePreset(ctx(),scope,clear?null:options(),auto);
        },
        latest:()=>latest?.room===room()?latest:null,profile:()=>profileFor(ctx(),'normal'),
        skipped:()=>skipRoom===room(),skip(){skipRoom=skipRoom===room()?null:room();}});
    el('#rpd-open').onclick=()=>studio.open(false);
}
function install(){
    if(document.getElementById(root.id))return;
    const host=document.querySelector('#extensions_settings2, #extensions_settings');
    if(!host)return;
    host.append(root);
    globalThis.yuniRpDirectorIntercept=(...args)=>runtime.intercept(...args).catch(()=>{
        runtime.reset();
        resetCopy();
        debug.textContent='이번 턴 지시 등록 실패';
    });
    const {eventSource:bus,eventTypes:events}=ctx();
    const on=(key,handler)=>{
        if(!events[key])return;
        bus.on(events[key],(...args)=>{
            try{return handler(...args);}
            catch{resetCopy();debug.textContent='확장 이벤트 처리 실패 · '+key;}
        });
    };
    runtime.bind(on);
    try{setupDesk();}catch{el('#rpd-open').textContent='제작 데스크 로드 실패 · 새로고침';}
    on('CHAT_CHANGED',changeChat);
    // ST fires these after CHAT_CHANGED. A first_message alone may be a reopened chat.
    for(const key of ['CHAT_CREATED','GROUP_CHAT_CREATED'])on(key,async()=>{
        const c=ctx();
        try{
            const next=forNewChat(c,ID);
            if(next&&!await setOptions(next)&&ctx().chatMetadata===c.chatMetadata)
                report('새 채팅 기본값 적용 실패 · 미니 감독에서 적용해줘.');
        }catch{if(ctx().chatMetadata===c.chatMetadata)report('기본값을 확인해줘.');}
    });
    on('CHARACTER_RENAMED',(oldName,newName)=>renamePreset(ctx(),oldName,newName));
    for(const k of ['PRESET_CHANGED','OAI_PRESET_CHANGED_AFTER']){
        on(k,()=>{clearTrial();forgetView();showProfile();});
    }
    on('GENERATION_STARTED',(_type,_args,dry)=>{if(!dry){if(trial)clearTrial();manualJob?.abort();}});
    for(const k of ['GENERATION_STOPPED','MESSAGE_EDITED','MESSAGE_DELETED','MESSAGE_SWIPED','MESSAGE_SWIPE_DELETED']){
        on(k,()=>{forgetView();if(trial||choice.value==='current')clearTrial();});
    }
    refresh();
}
if(document.readyState==='loading') document.addEventListener('DOMContentLoaded',install,{once:true});
else install();
