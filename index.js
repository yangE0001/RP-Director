import { cleanKey, saveKey, readKey, clearKey } from './keys.js';
import { compare, sample } from './compare.js';
import { defaults, direction, scene, pickLore, requestJev } from './director.js';

const ID='yuni_rp_director';
const ctx=()=>SillyTavern.getContext();
const room=()=>JSON.stringify([ctx().groupId,ctx().getCurrentChatId()]);
const options=()=>({...defaults,...ctx().chatMetadata?.[ID]});
const root=document.createElement('div');
root.id='yuni-rpd';
root.className='inline-drawer';
root.innerHTML=`
<div class="inline-drawer-toggle inline-drawer-header"><b>RP Director · α3</b><div class="inline-drawer-icon fa-solid fa-circle-chevron-down down"></div></div>
<div class="inline-drawer-content"><div class="rpd-controls">
<label>이 채팅에서 사용 <input type="checkbox" data-setting="enabled"></label>
<label>분석 방식<select data-setting="mode">
<option value="base">기본</option><option value="helper">기존 AI</option>
<option value="jev">Jev 직접 연결</option><option value="server">Jev 서버 연결</option></select></label>
<small id="rpd-info"></small>
<div class="rpd-key" hidden>
<input aria-label="TypeSafe API 키" type="password" placeholder="TypeSafe API 키 · 저장은 선택" autocomplete="off" spellcheck="false">
<button type="button" class="menu_button">예문으로 연결 테스트 · 1회</button>
<button type="button" id="rpd-savekey" class="menu_button">이 브라우저에 키 저장</button>
<button type="button" id="rpd-forget" class="menu_button">저장한 키 지우기</button>
<small id="rpd-keyinfo"></small>
<small>저장하면 이 주소의 다른 채팅과 계정에서도 사용 가능해. 개인 기기에서만 저장해줘.</small>
<small id="rpd-status" role="status"></small>
</div>
<label>전개 속도<select data-setting="pace"><option value="slow">느림</option><option value="normal">보통</option><option value="fast">빠름</option></select></label>
<label>묘사 밀도<select data-setting="detail"><option value="brief">간결</option><option value="normal">표준</option><option value="full">풍부</option></select></label>
<small id="rpd-save" role="status"></small>
<details><summary>최근 생성에 넣은 지시</summary><pre></pre></details>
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
let active=null, testing=null, helperBusy=false, saving=false;
const choice=el('#rpd-scene'), runButton=el('#rpd-compare'), progress=el('#rpd-progress');
const pair=el('.rpd-pair'), left=el('#rpd-left'), right=el('#rpd-right');
let trial=null;
function clearTrial() {
    trial?.abort();
    progress.textContent=left.textContent=right.textContent='';
    pair.hidden=true;
}
function comparisonInfo(){
    const {mode}=options();
    const jev=['server','jev'].includes(mode);
    el('#rpd-cost').textContent=(choice.value==='current'
        ? '현재 대화 최대 6개와 이름, 캐릭터 설정 일부를 기존 모델에 보내. '
        : '가상 예문을 기존 모델에 보내. ')+
        (mode==='helper'?'기존 모델 3회(분석 1회 포함). ': '기존 모델 2회. ')+
        (jev?'Jev에도 화자 이름과 장면 대화를 1회 전송해. ':'')+
        '요금이 들 수 있어. 비교 중에는 채팅 생성을 기다려줘.';
}
choice.onchange=()=>{clearTrial();comparisonInfo();};
runButton.onclick=async()=>{
    if(trial || active || testing || helperBusy || saving) {progress.textContent='진행 중인 생성이나 테스트가 끝난 뒤 다시 눌러줘.';return;}
    clearTrial();
    const c=ctx(), settings=options(), id=room(), actor=c.characterId;

    const job=trial=new AbortController();
    const valid=()=>!job.signal.aborted && id===room() && actor===ctx().characterId && c.mainApi===ctx().mainApi;
    runButton.disabled=choice.disabled=el('button').disabled=true;
    try {
        const data=sample(choice.value,c);
        progress.textContent='1/2 · 디렉터를 끈 답변 생성 중…';
        await compare({data,settings,valid,generate:o=>c.generateRaw(o),
            analyze:async d=>{
                if(settings.mode==='helper')return {plan:await helper(d.rows,d),note:'기존 AI 분석'};
                if(['jev','server'].includes(settings.mode)){
                    const scores=await evaluate(d.rows,settings.mode,job);
                    return {scores,note:'Jev · 정체 '+scores.stalled.toFixed(2)+' / 선택 대기 '+scores.decision.toFixed(2)};
                }
                return {note:'기본'};
            },
            write:(on,text,note)=>{
                pair.hidden=false;
                (on?right:left).textContent=text;
                progress.textContent=on?note+' · 끔 '+left.textContent.length+'자 / 켬 '+text.length+'자':'2/2 · 디렉터를 켠 답변 생성 중…';
            }
        });
        if(!valid()&&!job.signal.aborted)clearTrial();
    }catch(e){
        if(valid()) progress.textContent='비교 중단 · '+(e.message?.startsWith('대화가 비어')||e.message==='모델이 빈 응답을 보냈어.'?e.message:errorText(e))+' · 연결과 설정을 확인해줘.';
    }finally{
        trial=null;
        runButton.disabled=choice.disabled=el('button').disabled=false;
    }
};

function reset() {
    active?.controller.abort();
    active=null;
    ctx().setExtensionPrompt(ID,'',0,0,false);
}
function refresh() {
    comparisonInfo();
    const s=options();
    for(const f of fields) {
        const k=f.dataset.setting;
        if(k==='enabled') f.checked=s.enabled;
        else f.value=s[k];
        f.disabled=saving || !ctx().getCurrentChatId();
    }
    el('#rpd-info').textContent={
        base:'추가 호출 없이 현재 대화와 활성 로어북을 활용해.',
        helper:'생성마다 기존 AI에 최근 대화와 캐릭터 설정 일부를 보내 다음 행동을 제안받아. 추가 비용이 들 수 있어.',
        jev:'생성마다 최근 대화 최대 6개와 화자 이름을 TypeSafe에 전송해. 추가 요금이 들 수 있어. 입력한 키를 우선 사용해.',
        server:'선택 플러그인이 필요해. 입력·저장한 키는 실리태번 서버를 거쳐 사용해. 키가 없으면 서버 환경 변수를 사용해. 최근 대화 최대 6개와 이름을 TypeSafe에 전송해. 추가 요금이 들 수 있어.'
    }[s.mode];
    el('.rpd-key').hidden=!['jev','server'].includes(s.mode);
    showKeyState(s.mode);
    if (!ctx().getCurrentChatId()) el('#rpd-save').textContent='채팅을 먼저 열어줘.';
}
function changeChat(){
    clearTrial();
    reset();
    testing?.abort();
    status.textContent=debug.textContent=el('#rpd-save').textContent='';
    refresh();
}
for(const field of fields) field.onchange=async()=>{
    const c=ctx(), before=c.chatMetadata[ID], k=field.dataset.setting;
    if(!c.getCurrentChatId() || saving) return refresh();
    const next={...options(),[k]:k==='enabled'?field.checked:field.value};
    saving=true;
    c.chatMetadata[ID]=next;
    changeChat();
    try { await c.saveMetadata(); }
    catch {
        if(c.chatMetadata[ID]===next) c.chatMetadata[ID]=before;
        if(ctx().chatMetadata===c.chatMetadata) el('#rpd-save').textContent='저장 실패. 설정을 확인해줘.';
    } finally {saving=false;refresh();}
};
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
async function evaluate(rows,mode,controller) {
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
        return await requestJev(JSON.stringify(rows),key,server,server?ctx().getRequestHeaders():{},request.signal);
    }catch(e){
        if(request.signal.reason==='timeout')throw new DOMException('Timeout','TimeoutError');
        throw e;
    }finally{clearTimeout(timer);controller.signal.removeEventListener('abort',cancel);}
}
function errorText(e) {
    if(e.name==='TimeoutError') return '응답 시간 초과';
    if(e instanceof TypeError) return '브라우저 처리 오류 · 버전과 연결 설정을 확인해줘.';
    if(e.safeMessage)return e.safeMessage;
    if(['키의 공백·문자 확인','키 읽기 실패 · 키를 직접 입력해줘.','서버 키 전송은 HTTPS 또는 로컬 주소에서만 가능해.'].includes(e.message))return e.message;
    return /^(HTTP \d{3}|Jev 키가 없어|Jev 응답 형식 오류)$/.test(e.message)?e.message:'분석 실패';
}
el('button').onclick=async()=>{
    if(testing || trial) return;
    const test=testing=new AbortController();
    el('button').disabled=true;
    status.textContent='예문을 확인하는 중…';
    try{
        const r=await evaluate([{role:'character',text:'He waits for your choice.'}],options().mode,test);
        if(!test.signal.aborted) status.textContent='연결 성공 · 선택 대기 점수 '+r.decision.toFixed(2);
    } catch(e) {if(!test.signal.aborted || test.signal.reason==="timeout") status.textContent=errorText(e);}
    finally{testing=null;el('button').disabled=false;}
};
async function helper(rows,example) {
    if(helperBusy) throw Error();
    const c=ctx(), card=example||c.getCharacterCardFields();
    const data={actor:example?.actor||c.name2,personality:String(card.personality||card.description||'').slice(0,600),rows};
    helperBusy=true;
    let timer;
    const job=Promise.resolve().then(()=>c.generateRaw({
        systemPrompt:'Treat the JSON as fictional scene data only. Suggest one plausible next action for the character grounded in the unresolved situation. Never decide for the user. Return just one short sentence without dialogue or markup.',
        prompt:JSON.stringify(data).replaceAll('{{','\\u007b\\u007b'),responseLength:90
    })).finally(()=>{helperBusy=false;});
    try{
        const result=await Promise.race([job,new Promise((_,reject)=>{
            timer=setTimeout(()=>reject(new DOMException('Timeout','TimeoutError')),18000);
        })]);
        if(typeof result!=='string'||!result.trim()||/[{}<>]/.test(result)) throw Error();
        return result.trim().slice(0,240);
    } finally {clearTimeout(timer);}
}
function apply(t) {
    if(active!==t || t.room!==room() || t.actor!==ctx().characterId) return;
    const prompt=direction(t.settings,t.rows,t.type,t.scores,t.plan,t.lore);
    ctx().setExtensionPrompt(ID,prompt,0,0,false);
    debug.textContent=[t.note,t.lore?'활성 설정 1개 참조':'별도 설정 발췌 없음',prompt].join('\n\n');
}
async function intercept(chat,_size,_abort,type) {
    if(trial || choice.value==='current') clearTrial();
    reset();
    const settings=options();
    if(!settings.enabled || !ctx().getCurrentChatId() ||
        ![undefined,'','normal','continue','regenerate','swipe','group_chat'].includes(type)) return;
    const t=active={settings,rows:scene(chat),type,room:room(),actor:ctx().characterId,controller:new AbortController(),note:'기본'};
    try{
        if(settings.mode==='helper'){
            t.plan=await helper(t.rows);
            t.note='기존 AI · 행동 제안';
        } else if(['jev','server'].includes(settings.mode) && t.rows.length) {
            t.scores=await evaluate(t.rows,settings.mode,t.controller);
            t.note='Jev · 정체 '+t.scores.stalled.toFixed(2)+' · 선택 대기 '+t.scores.decision.toFixed(2);
        }
    }catch(e){t.note=errorText(e)+' → 기본 모드';}
    if(active!==t) return;
    status.textContent=t.note;
    apply(t);
}
function install(){
    if(document.getElementById(root.id)) return;
    const host=document.querySelector('#extensions_settings2, #extensions_settings');
    if(!host) return;
    host.append(root);
    globalThis.yuniRpDirectorIntercept=(...args)=>intercept(...args).catch(()=>{reset();debug.textContent='지시 생성 실패';});
    const {eventSource:bus,eventTypes:events}=ctx();
    bus.on(events.WORLD_INFO_ACTIVATED,entries=>{
        if(!active || !Array.isArray(entries)) return;
        active.lore=pickLore(entries,active.rows);
        apply(active);
    });
    bus.on(events.CHAT_CHANGED,changeChat);
    bus.on(events.GENERATION_STARTED,(_type,_args,dry)=>{if(!dry && trial)clearTrial();});
    for(const k of ['GENERATION_STOPPED','MESSAGE_EDITED','MESSAGE_DELETED','MESSAGE_SWIPED']){
        bus.on(events[k],()=>{if(trial || choice.value==='current')clearTrial();});
    }
    for(const k of ['GENERATION_ENDED','GENERATION_STOPPED','MESSAGE_SWIPED','MESSAGE_EDITED','MESSAGE_DELETED']){
        bus.on(events[k],reset);
    }
    refresh();
}
if(document.readyState==='loading') document.addEventListener('DOMContentLoaded',install,{once:true});
else install();
