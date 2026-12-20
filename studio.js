import { css,I } from './studio-theme.js';
import { controls,usesWriter } from './studio-settings.js';
import { read,editJournal,kinds,states,secret,exportJournal,parseBackup } from './ledger.js';
import { study } from './director.js';
import { visible,prose } from './prose.js';

const labels=['감독실','등장인물','서사 기록','세계 관리','비공개 연출','문체 관리','감독 설정','분석 로그'];
const signalNames={stalled:'서사 정체',decision:'선택 대기',emotional:'감정선',repetition:'반복',descriptive:'과잉 묘사',hook:'반응 여지'};
const e=v=>String(v??'').replace(/[&<>"']/g,m=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[m]));
const btn=(label,action,style='',aria='')=>`<button type="button" class="${style}" data-act="${e(action)}" ${aria?'aria-label="'+e(aria)+'" title="'+e(aria)+'"':''}>${label}</button>`;
const tag=(t,g=false)=>`<span class="tag ${g?'gold':''}">${e(t)}</span>`;
const card=(body,cls='')=>`<article class="card ${cls}">${body}</article>`;
const head=(n,t,action='',text='자세히')=>`<div class="hd">${I(n)}<h2>${e(t)}</h2>${action?btn(e(text)+I(8),action):''}</div>`;
const stack=t=>'<div class="stack">'+t+'</div>';
const row=t=>'<div class="row">'+t+'</div>';
const two=t=>'<div class="between">'+t+'</div>';
const empty=t=>'<p class="blank">'+e(t)+'</p>';
const line=(t,body,action,icon='',tail='')=>btn(icon+'<span class="grow"><b>'+e(t)+'</b><span style="display:block" class="sub">'+e(body)+'</span></span>'+tail+I(8),action,'item');
const select=(key,options,value,form=false)=>`<select ${form?'name':'data-key'}="${key}">${Object.entries(options).map(([v,t])=>`<option value="${e(v)}" ${v===value?'selected':''}>${e(t)}</option>`).join('')}</select>`;
const sw=(s,k)=>`<button type="button" role="switch" aria-label="${controls[k][0]}" aria-checked="${s[k]}" class="switch ${s[k]?'y':''}" data-act="set:${k}"></button>`;
const setting=(s,k)=>`<div class="field task"><label for="rpd-val-${k}">${controls[k][0]}</label>${typeof controls[k][1]==='boolean'?sw(s,k):select(k,controls[k][1],s[k]).replace('<select ','<select id="rpd-val-'+k+'" ')}</div>`;
const stamp=t=>t?new Date(t).toLocaleString('ko-KR',{month:'numeric',day:'numeric',hour:'2-digit',minute:'2-digit'}):'';
const snippet=(text,n=80)=>text.length>n?text.slice(0,n)+'…':text;
const pad=(n,size=2)=>String(n).padStart(size,'0');
const str=t=>String(t||'').trim();
const filmTitle=t=>snippet(t.replace(/\s+/g,' '),24);
const brand='<div class="brand">'+I(0)+'<div>RP Director<small>STUDIO　/　β3</small></div></div>';
function bars(scores){
    if(!scores||!Object.values(scores).some(Number.isFinite))return empty('Jev 점수가 아직 없어. 기본 모드와 기존 AI 모드는 숫자 없이 판독해.');
    return Object.entries(signalNames).map(([k,v])=>{
        const score=scores[k],valid=Number.isFinite(score)&&score>=0&&score<=1;
        return `<div class="signal"><span>${v}</span><div class="bar"><b style="width:${valid?score*100:0}%;opacity:${score>=.6?1:.72}"></b></div><time>${valid?score.toFixed(2):'–'}</time></div>`;
    }).join('');
}
export function dashboardData(c){
    const chat=c.chat||[],people=new Map(),scenes=[];
    let turns=0;
    for(let i=0;i<chat.length;i++){
        const m=chat[i];
        if(!visible(m)||m.extra?.ooc_chat)continue;
        if(!m.is_user)turns++;
        if(i<chat.length-120)continue;
        const text=prose(m.mes);
        if(!text)continue;
        const who=str(m.name)||str(m.is_user?c.name1:c.name2)||'이름 없음';
        people.set(who,{who,user:m.is_user===true,last:snippet(text,180),index:i});
        if(!m.is_user)scenes.push({who,index:i,title:filmTitle(text),turn:turns,take:(Number(m.swipe_id)||0)+1});
    }
    const actor=str(c.groupId!=null?scenes.at(-1)?.who:c.name2)||scenes.at(-1)?.who||'';
    for(const [who,user] of [[actor,false],[str(c.name1),true]])if(who&&!people.has(who))people.set(who,{who,user});
    const state=read(c);
    for(const r of state.records)if(r.kind==='cast'&&r.actor&&!people.has(r.actor)&&r.status!=='dropped')people.set(r.actor,{who:r.actor,user:false});
    return {...state,actor,info:study(chat,actor),people:[...people.values()],scenes,turns};
}
function slate(d,c,s,elapsed){
    const last=d.scenes.at(-1),world=d.records.find(r=>r.kind==='world'&&r.status==='open');
    const name=snippet(str(c.getCurrentChatId())||'채팅을 열어줘',56);
    return `<article class="prod"><div class="stripes"></div>
    <div class="slate"><span class="mono"><i class="dot" ${s.enabled?'':'style="background:#b5ab98"'}></i> ${s.enabled?'REC':'PAUSE'}　/　CALL SHEET</span><time class="mono" id="tc" title="감독실 열람 시간">${elapsed}</time></div>
    <div class="paper"><div><div class="print"><span class="mark">${c.groupId!=null?'GROUP':'CHAT'}</span><b>${e(snippet(d.actor||'RP DIRECTOR',40))}</b></div>
    <h2>${e(world?.title||name)}</h2><div class="row">${I(14)}${e(world?snippet(world.text,65):'배경 미기록')} ${I(2)}${d.people.length}명</div></div>
    <div class="meta"><div><span class="cap">SCENE</span><b>${pad(d.turns,3)}</b></div><div><span class="cap">TAKE</span><b>${pad(last?.take||1)}</b></div>${btn('장면 기록 '+I(20),'tab:2')}</div></div></article>`;
}
function frames(d){
    const items=d.scenes.slice(-3);
    if(!items.length)return empty('첫 답변이 오면 장면이 여기에 쌓여.');
    return '<div class="film" style="grid-template-columns:repeat('+items.length+',minmax(0,1fr))">'+items.map(v=>btn('<time>#'+pad(v.turn,3)+' · '+pad(v.take)+'</time><b>'+e(v.title)+'</b>','scene:'+v.index)).join('')+'</div>';
}
function summary(d,s,v){
    const last=d.logs[0],note=v?.notes?.join(' · ')||v?.note||last?.summary||'아직 연출 기록이 없어. 현재 대화로 미리보기를 실행할 수 있어.';
    return row(tag(s.enabled?controls.intensity[1][s.intensity]+' 연출':'연출 꺼짐',true)+tag(s.genre==='auto'?d.info.genre:s.genre)+tag(v?.preview?'미리보기':d.info.progress))+
        '<div class="quote">'+e(note)+'</div>'+row(I(16)+'<small>유저 선택 보호 · 문체 유지 '+controls.styleMode[1][s.styleMode]+'</small>');
}
function controlsPage(s){
    const block=(i,title,keys,tip='')=>card(head(i,title)+keys.map(k=>setting(s,k)).join('')+(tip?'<p class="note">'+e(tip)+'</p>':''));
    return '<div class="cols">'+block(0,'연결과 작가',['enabled','mode','combine','writer','explore'],
        '기본은 로컬. Jev는 최근 대화와 이름을 전송해. 기존 AI 또는 Jev 결합 시 추가 과금이 가능해. 작가 모드는 관련 기록·노출용 단서도 기존 AI에 전송하고 채팅에 기록해.')+
        block(6,'장면 연출',['genre','intensity','freedom','autonomy','pace','relationship','resolution'])+
        block(3,'연속성',['clues','mistakes','offstage','styleMode','detail','spoilers'])+
        card(head(17,'기록 백업')+empty('이 채팅의 기록과 판독 이력을 JSON으로 내보내. 비공개 각본도 포함돼. API 키와 연결 설정은 제외해.')+
        row(btn('내보내기','export','btn')+btn('복원','import','btn'))+
        '<input type="file" id="restore" hidden accept=".json,application/json"><hr class="sep">'+
        empty('키 관리와 연결 테스트, 끔·켬 비교는 실리태번 확장 설정의 RP Director에서 사용할 수 있어.')+
        '<p class="note">'+(usesWriter(s)?'작가 모드 사용 중 · 기존 AI 최대 1회':'자동 각본을 쓰려면 작가 모드와 기존 AI 또는 Jev 결합을 켜줘.')+'</p>')+'</div>';
}
function recordList(d,filter){
    const html=d.records.map((r,i)=>filter(r)?line(r.title,(r.actor?r.actor+' · ':'')+snippet(r.text,74),'record:'+i,r.locked?I(4):'',tag(states[r.status],r.status==='open')):'').join('');
    return html||empty('아직 해당 기록이 없어. 직접 추가하거나 작가 모드를 사용할 수 있어.');
}
function recordForm(kind,r){
    const priv=secret(kind);
    return `<form id="recordForm">
    <label>제목<input type="text" name="title" required maxlength="80" value="${e(r?.title)}"></label>
    <label>적용할 화자 · 정확한 이름<input type="text" name="actor" maxlength="80" value="${e(r?.actor)}" placeholder="공통 기록은 비워 두기"></label>
    <label>${priv?'비공개 내용 · 본문에 직접 보내지 않음':'내용 · 관련 장면에서 AI가 참조 가능'}<textarea name="text" required maxlength="500">${e(r?.text)}</textarea></label>
    ${priv?'<label>노출해도 되는 행동이나 단서<textarea name="cue" maxlength="200" placeholder="진실을 숨기려면 관찰 가능한 부분만 적어줘. 비우면 노출 안 함">'+e(r?.cue)+'</textarea></label>':''}
    <label>상태${select('status',states,r?.status||'open',true)}</label>
    <label><input type="checkbox" name="locked" ${r?.locked?'checked':''}> 고정 · 자동 변경 금지</label>
    <button type="submit" class="primary">기록 저장</button></form>`;
}
function logDetail(v){
    return '<div class="body">'+e([v.note,v.summary||v.notes?.join(' · '),v.location,v.delivery,v.result&&'출력 관찰 · '+v.result,v.review].filter(Boolean).join('\n'))+'</div>'+
        bars(v.scores)+'<hr class="sep"><small>'+e(v.duration??0)+' ms · 주입문 '+e(v.chars??v.prompt?.length??0)+'자</small>'+
        (v.prompt?'<textarea class="large" readonly id="previewText">'+e(v.prompt)+'</textarea>'+btn('주입문 복사','copy','btn'):
        empty('이전 턴이나 보호 중인 주입문 원문은 여기에서 표시하지 않아.'));
}
export function mountStudio(api){
    const host=document.createElement('div');host.id='yuni-rpd-studio';
    const shadow=host.attachShadow({mode:'open'});
    // Keep SillyTavern's global swipe, send and stop shortcuts out of the editor.
    for(const type of ['keydown','keyup'])shadow.addEventListener(type,event=>event.stopPropagation());
    shadow.innerHTML='<style>'+css+'</style><dialog id="desk" aria-label="RP Director"><div id="wrap" data-look="2"><div id="shell"></div></div><div role="status" id="toast"></div></dialog><dialog id="modal" aria-label="상세"></dialog>';
    document.body.append(host);
    const q=x=>shadow.querySelector(x),desk=q('#desk'),shell=q('#shell'),modal=q('#modal');
    let tab=0,mini=false,unlocked=false,selected='',filter='all',d,s,c,v,interval,timeout,started,elapsed=0,editing=null,confirmAction=null;
    let shortcut=null;
    function attach(){
        const parent=document.querySelector('#leftSendForm');
        if(!parent||document.getElementById('yuni-rpd-mini'))return;
        shortcut=document.createElement('button');shortcut.type='button';shortcut.id='yuni-rpd-mini';
        shortcut.title='RP Director · 미니 감독';shortcut.setAttribute('aria-label',shortcut.title);
        shortcut.innerHTML=I(0);shortcut.onclick=()=>open(true);parent.append(shortcut);
    }
    function closeModal(){
        if(modal.open)modal.close();
        editing=confirmAction=null;
        modal.replaceChildren();
    }
    modal.addEventListener('close',()=>{if(!modal.open)closeModal();});
    function notify(text){
        if(!desk.open)return;
        if(modal.open&&q('.notice')){q('.notice').textContent=text;return;}
        clearTimeout(timeout);q('#toast').textContent=text;
        timeout=setTimeout(()=>{q('#toast').textContent='';},3000);
    }
    function pop(title,body){
        modal.innerHTML=two('<h2>'+e(title)+'</h2>'+btn(I(9),'dismiss','icon','닫기'))+
            '<hr class="sep">'+body+'<div role="status" class="notice"></div>';
        if(!modal.open)modal.showModal();modal.scrollTop=0;
    }
    function ask(title,body,fn){
        confirmAction=fn;pop(title,'<p>'+e(body)+'</p><br>'+row(btn('취소','dismiss','btn')+btn('확인','confirm','primary')));
    }
    function tc(){
        const ms=elapsed+(started==null?0:Date.now()-started),t=Math.floor(ms/1000);
        return [Math.floor(t/3600),Math.floor(t/60)%60,t%60,Math.floor(ms%1000*24/1000)].map(x=>pad(x)).join(':');
    }
    function tick(){const n=q('#tc');if(n&&started!=null)n.textContent=tc();}
    function setClock(on){
        if(on&&started==null)started=Date.now();
        if(!on&&started!=null){elapsed+=Date.now()-started;started=null;}
    }
    function nav(i){return btn(I(i)+labels[i],'tab:'+i,tab===i?'on':'');}
    const add=(k,label=kinds[k]+' 추가')=>btn(I(19)+e(label),'add:'+k,'btn');
    function page(){
        if(mini)return stack(card(head(0,'미니 감독','tab:0','감독실')+summary(d,s,v)+'<hr class="sep">'+
            row(btn(api.skipped()?'생략 취소':'한 턴 생략','skip','btn')+btn('재분석','preview','btn')+btn('로그','tab:7','gold')),'mini'));
        switch(tab){
        case 0:{
            const log=v||d.logs[0];
            return stack(slate(d,c,s,tc())+'<div class="grid">'+
                card(head(0,'이번 턴 연출','tab:6')+summary(d,s,v)+'<hr class="sep">'+
                    two(btn(I(17)+'재분석','preview','btn')+btn((v?.prompt?'주입문 보기':'분석 보기')+I(8),v?'latest':'tab:7','gold')))+
                card(head(13,'장면 판독','tab:7')+bars(log?.scores)+two('<small>'+e(log?.note||'판독 대기')+'</small><small>연속 정체 '+d.info.streak+'회</small>'))+
                '</div>'+card(head(2,'최근 장면','tab:2')+frames(d)));
        }
        case 1:{
            const a=d.people.find(p=>p.who===selected)||d.people.find(p=>p.who===d.actor)||d.people[0];
            const people=d.people.map((p,i)=>line(p.who,p.user?'유저 · 직접 조작':p.index!=null?'최근 발화 #'+(p.index+1):'등록 인물','person:'+i,
                '<span class="avatar">'+e([...p.who][0])+'</span>',p===a?tag('선택',true):'')).join('');
            return '<div class="grid">'+card(head(1,'등장인물 '+d.people.length+'명')+people+add('cast'))+
                card(a?head(1,a.who)+'<p class="quote">'+e(a.last||'최근 대사 없음')+'</p>'+
                (a.user?empty('유저의 대사와 결정은 직접 입력해.'):empty(study(c.chat,a.who).styleLabel))+
                '<hr class="sep"><h3>목표와 관계</h3>'+recordList(d,r=>r.kind==='cast'&&(r.actor===a.who||!r.actor))+
                (a.user?'':btn(I(19)+'인물 기록','actor:'+d.people.indexOf(a),'btn')):empty('채팅을 열어줘.'))+'</div>';
        }
        case 2:return stack(card(head(2,'진행 이력')+frames(d)+'<hr class="sep">'+row(add('event')+add('promise')))+
            card('<div class="tabs">'+Object.entries({all:'전체',...states}).map(([k,t])=>btn(t,'filter:'+k,k===filter?'sel':'')).join('')+'</div>'+
            recordList(d,r=>['event','promise'].includes(r.kind)&&(filter==='all'||r.status===filter))));
        case 3:return stack(card(head(3,'시간과 장소')+add('world')+recordList(d,r=>r.kind==='world'))+
            card(head(4,'장면 밖 활동','tab:4')+setting(s,'offstage')+empty('비공개 기록은 연출 탭에서 관리해. 장면과 관련된 단서만 허용된 화자에게 전달해.')));
        case 4:{
            const allowed=unlocked||s.spoilers==='off';
            return stack(card(setting(s,'spoilers'))+(allowed?card(head(4,'비공개 기록','hide','다시 가리기')+
                empty('채팅 파일과 백업에는 평문으로 저장돼. 노출용 단서는 모델에 전송될 수 있어.')+
                row(Object.keys(kinds).filter(secret).map(k=>add(k,kinds[k])).join(''))+recordList(d,r=>r.private)):
                card('<span class="stamp">CONFIDENTIAL</span>'+I(4,'big')+'<h2>비공개 각본</h2>'+
                empty(s.spoilers==='partial'?'비공개 기록 '+d.records.filter(r=>r.private).length+'건':'내용과 개수를 모두 가렸어.')+
                btn('이번에만 열람','reveal','primary'),'center')));
        }
        case 5:return stack(card(head(5,'화자 문체')+setting(s,'styleMode')+'<div class="quote">'+e(d.info.styleLabel)+'</div>'+
            empty('최근 같은 화자 본문 '+d.info.samples+'개 · 상태창과 OOC 제외')+
            '<hr class="sep"><h3>프리셋 판독</h3>'+empty(api.profile().notes.join(' · ')),'sheet')+
            card(head(5,'내 문체 기준')+add('style')+recordList(d,r=>r.kind==='style')));
        case 6:return controlsPage(s);
        case 7:return stack(card(head(7,'판독 이력')+row(btn('재분석','preview','btn')+(v?btn('현재 분석','latest','btn'):''))+
            empty('최대 80개 · 출력 변화는 문장 비교에 따른 추정이야. 주입문 원문은 저장하지 않아.')+
            (d.logs.map((l,i)=>line('#'+l.at+' · '+l.actor,stamp(l.time)+' · '+l.result+' · '+l.delivery,'log:'+i)).join('')||empty('아직 저장된 판독이 없어.'))));
        }
    }
    function draw(){
        c=api.ctx();s=api.options();v=api.latest();
        if(shortcut)shortcut.classList.toggle('rpd-live',s.enabled);
        if(!desk.open)return;
        if(!c.getCurrentChatId()){desk.close();return;}
        q('#wrap').setAttribute('data-page',String(tab));
        d=dashboardData(c);setClock(s.enabled&&!mini&&tab===0);
        desk.classList.toggle('compact',mini);
        shell.innerHTML=(mini?'':'<aside>'+brand+'<nav><span class="cap">WORKSPACE</span>'+[0,1,2,3,4].map(nav).join('')+
            '<span class="cap">SYSTEM</span>'+[5,6,7].map(nav).join('')+'</nav><div class="foot"><div>'+e(controls.mode[1][s.mode])+' · β3</div></div></aside>')+
            '<section><header class="between">'+(mini?brand:'<div class="desk row">'+I(2)+e(snippet(str(c.getCurrentChatId()),30))+'</div><div class="mob">'+brand+'</div>')+
            row((mini?'':btn(I(18),'mini','btn','미니 감독'))+sw(s,'enabled')+btn(I(9),'close','icon','닫기'))+
            '</header><main>'+(mini?'':'<div class="between" id="title"><h1>'+labels[tab]+'</h1>'+tag(controls.mode[1][s.mode],true)+'</div>')+
            page()+'</main></section>'+(mini?'':'<div class="mob dock">'+[0,1,2,3].map(nav).join('')+btn(I(12)+'전체','menu',tab>=4?'on':'')+'</div>');
    }
    function refresh(reset=false){
        if(reset){closeModal();unlocked=false;selected='';filter='all';q('#toast').textContent='';}
        try{draw();}catch{if(desk.open)shell.innerHTML=card(empty('기록을 불러오지 못했어. 채팅을 확인해줘.')+btn('닫기','close','btn'));}
    }
    function open(small){
        if(!api.ctx().getCurrentChatId()){api.store.report('채팅을 먼저 열어줘.');return;}
        mini=small;tab=0;elapsed=0;unlocked=false;
        if(!desk.open)desk.showModal();
        refresh();desk.scrollTop=0;clearInterval(interval);interval=setInterval(tick,100);
    }
    desk.addEventListener('close',()=>{if(desk.open)return;closeModal();setClock(false);clearInterval(interval);unlocked=false;shell.replaceChildren();q('#toast').textContent='';d=c=v=null;});
    function edit(kind,item={}){
        if(!Object.hasOwn(kinds,kind)||secret(kind)&&(!unlocked&&s.spoilers!=='off'))return;
        editing={kind,item,context:c,key:d.key};
        pop(kinds[kind],recordForm(kind,item));
    }
    async function commit(value,context,key){
        if(api.busy()||context.chatMetadata!==api.ctx().chatMetadata||read(context).key!==key)throw Error('생성이나 채팅 변경 후 다시 열어줘.');
        await api.store.write(context,j=>{editJournal(j,d,{...value,source:'manual'});});
        closeModal();filter='all';refresh();notify('기록을 저장했어.');
    }
    async function option(k,value){
        if(!Object.hasOwn(controls,k))return;
        if(!await api.setOption(k,value)){refresh();notify('저장되지 않았어. 생성이 끝난 뒤 연결을 확인해줘.');return;}
        refresh();notify('채팅 설정 저장됨');
    }
    async function action(raw){
        const [op,arg]=raw.split(':'),n=Number(arg);
        if(op==='close')return desk.close();
        if(op==='dismiss')return closeModal();
        if(op==='confirm'){const fn=confirmAction;closeModal();return fn?.();}
        if(op==='menu')return pop('전체 메뉴','<nav style="margin:0">'+labels.map((_,i)=>nav(i)).join('')+'</nav>');
        if(op==='tab'||op==='mini'){
            closeModal();mini=op==='mini';tab=mini?0:n;unlocked=false;filter='all';refresh();desk.scrollTop=0;return;
        }
        if(op==='set')return option(arg,!s[arg]);
        if(op==='person'){selected=d.people[n].who;refresh();if(desk.clientWidth<=800)q('.grid>.card:last-child')?.scrollIntoView({block:'start'});}
        if(op==='actor')edit('cast',{actor:d.people[n].who});
        if(op==='filter'){filter=arg;refresh();}
        if(op==='skip'){
            if(!s.enabled||api.busy())return notify('연출을 켜고 생성이 끝난 뒤 사용해줘.');
            api.skip();refresh();notify(api.skipped()?'다음 생성 한 번 생략':'생략 취소');
        }
        if(op==='latest'&&v)pop('현재 분석',logDetail(v));
        if(op==='log')pop('#'+d.logs[n].at+' · '+d.logs[n].actor,logDetail(d.logs[n]));
        if(op==='scene'){
            const m=c.chat[n];if(visible(m)&&!m.extra?.ooc_chat)pop('#'+(n+1)+' · '+m.name,'<div class="body">'+e(prose(m.mes).slice(0,4000))+'</div>');
        }
        if(op==='copy'){
            const field=q('#previewText');
            try{await navigator.clipboard.writeText(field.value);notify('복사 완료');}catch{field.select();notify('선택된 문장을 직접 복사해줘.');}
        }
        if(op==='add')edit(arg);
        if(op==='record'){
            const r=d.records[n];
            if(r.private&&!unlocked&&s.spoilers!=='off')return;
            editing={kind:r.kind,item:r,context:c,key:d.key};
            pop(r.title,row(tag(kinds[r.kind])+tag(states[r.status],true)+tag(r.source==='writer'?'작가 제안':'직접 등록'))+
                '<div class="body">'+e([r.actor&&'화자 · '+r.actor,r.text,r.cue&&'노출 단서 · '+r.cue,r.evidence&&'발화 근거 · '+r.evidence].filter(Boolean).join('\n\n'))+'</div>'+
                row(btn(I(4)+(r.locked?'고정 해제':'고정'),'lock','btn')+(!r.locked?btn(I(5)+'수정','modify','btn'):'')));
        }
        if(op==='modify'&&editing&&!editing.item.locked)edit(editing.kind,editing.item);
        if(op==='lock'&&editing)return commit({...editing.item,locked:!editing.item.locked},editing.context,editing.key);
        if(op==='reveal')ask('스포일러 열람','탭을 나가면 다시 가려져. 지금 볼까?',()=>{unlocked=true;refresh();});
        if(op==='hide'){unlocked=false;if(s.spoilers==='off')return option('spoilers','full');refresh();}
        if(op==='preview'){
            const run=async()=>{notify('현재 장면 분석 중…');await api.preview();refresh();notify('미리보기 · 실제 주입과 저장 없음');};
            if(s.mode==='base')return run();
            return ask('현재 장면 재분석','최근 대화와 이름을 선택한 분석 모델에 전송해. 기존 AI 사용 시 캐릭터 설정과 작가 기록 일부도 전송될 수 있어. 최대 '+(s.combine&&['jev','server'].includes(s.mode)?2:1)+'회 과금될 수 있어. 진행할까?',run);
        }
        if(op==='export')ask('기록 내보내기','비공개 각본과 발화 근거까지 포함된 JSON이야. 개인 기기에 저장할까?',()=>{
            const a=document.createElement('a');a.href=URL.createObjectURL(new Blob([JSON.stringify(exportJournal(api.ctx()))],{type:'application/json'}));
            a.download='RP-Director-'+Date.now()+'.json';a.click();setTimeout(()=>URL.revokeObjectURL(a.href),30000);
        });
        if(op==='import')q('#restore').click();
    }
    function failed(err){notify(err?.message?.slice(0,100)||'작업을 완료하지 못했어.');}
    shadow.addEventListener('click',event=>{
        const b=event.target.closest?.('[data-act]');if(b)action(b.dataset.act).catch(failed);
    });
    shadow.addEventListener('submit',event=>{
        event.preventDefault();if(!editing||event.target.id!=='recordForm')return;
        const data=Object.fromEntries(new FormData(event.target));
        commit({...editing.item,kind:editing.kind,...data,locked:data.locked==='on'},editing.context,editing.key).catch(failed);
    });
    async function restore(file){
        if(!file)return;
        const prev=c,meta=c.chatMetadata;
        if(file.size>9000000)throw Error('백업 크기를 확인해줘.');
        const j=parseBackup(await file.text(),prev);
        if(api.ctx().chatMetadata!==meta||!desk.open)return;
        ask('기록 복원','현재 채팅의 감독 기록과 로그를 백업으로 교체해. 이전 기록이 필요하면 먼저 내보내줘. 복원할까?',async()=>{
            if(api.busy()||api.ctx().chatMetadata!==meta)throw Error('생성 후 다시 시도해줘.');
            await api.store.write(prev,()=>j);refresh(true);notify('현재 대화와 일치하는 기록을 복원했어.');
        });
    }
    shadow.addEventListener('change',event=>{
        const f=event.target;
        if(f.dataset.key)option(f.dataset.key,f.value).catch(failed);
        if(f.id==='restore'){restore(f.files[0]).catch(failed);f.value='';}
    });
    attach();refresh();return {open,refresh,notify};
}
