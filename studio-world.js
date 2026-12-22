import {e,btn,card,row,two,head,tag,empty,line,select} from './studio-elements.js';
import {I} from './studio-theme.js';
import {catalog,currentWorld,binding,saveWorld,bindWorld} from './world-catalog.js';
import {listBooks} from './world-books.js';
import {scanWorld,categories,vectorItems,aiItems} from './world-index.js';
import {classify} from './world-ai.js';
import {syncVectors} from './world-vectors.js';

const modes={basic:'기본 · 연결 안 함',auto:'자동 · 로어북',detail:'상세 · 로어북과 직접 설정'};
const scopes={private:'보관만 · 모델 전송 안 함',public:'공개 · 모든 화자',actor:'지정한 화자만'};
const access={private:'보호·제외',unknown:'열람 전용',public:'공개',actor:'화자 한정'};
const button=(title,op,primary=false)=>btn(e(title),'atlas:'+op,primary?'primary':'btn');
const tick=(id,label,checked=false)=>'<label class="wk-check"><input type="checkbox" id="'+id+'" '+(checked?'checked':'')+'><span>'+e(label)+'</span></label>';
const options=names=>Object.fromEntries(names.map(s=>[s,s]));
const names=w=>w.books.length+'권 · 직접 설정 '+w.rules.length+'건';
const note=s=>'<p class="note">'+e(s)+'</p>';

export function worldCard(c,latest){
    const w=currentWorld(c),link=binding(c),has=catalog(c).length;
    const notice=w?'':link.mode==='basic'?'이 채팅은 기존 감독 설정을 사용해.':'연결한 세계관을 찾지 못했어. 다시 선택해줘.';
    const info=latest?.library;
    const tool=(label,op,icon,primary=false)=>btn(I(icon)+'<span>'+e(label)+'</span>','atlas:'+op,primary?'primary':'btn');
    const connected=w?'<div class="row wk-status">'+tag(modes[link.mode],true)+tag(names(w))+
        (link.semantic?tag('의미 검색'):'')+(link.judge?tag('Jev 연동'):'')+'</div>'+
        (info?line('최근 세계관 판독','검토 '+info.count+'건 · 후보 '+info.candidates+'건 · 반영 '+info.used+'건','latest'):'')+
        '<div class="wk-actions">'+tool('분석 · 동기화','scan',13,true)+tool('로어북 관리','edit',2)+tool('직접 설정','rules',5)+'</div>':
        empty(notice);
    const linked=link.mode!=='basic';
    const footer='<div class="wk-footer'+(linked?'':' single')+'">'+
        tool('새 세계관','new',19,!linked)+
        (linked?btn('기본으로 돌아가기','atlas:off','wk-off'):'')+'</div>';
    return card(head(3,w?.name||'채팅 세계관',has?'atlas:link':'',w?'변경':'선택')+connected+footer+
        '<small class="wk-help">세계관은 같은 계정에서 공유해. 사건과 인물 변화는 이 채팅에만 남아.</small>','wk-card');
}

export function worldStudio({api,q,pop,closeModal,refresh,notify}){
    let task,session;
    const reset=()=>{task?.abort();task=null;session=null;};
    const active=s=>!!s&&s===session&&s.meta===api.ctx().chatMetadata&&s.room===api.ctx().getCurrentChatId();
    const present=s=>active(s)&&q('#modal').open;
    function begin(){
        reset();
        const c=api.ctx();
        return session={c,meta:c.chatMetadata,room:c.getCurrentChatId(),world:currentWorld(c),link:binding(c),all:catalog(c)};
    }
    const assertCurrent=s=>{
        if(!active(s)||api.busy())throw Error('채팅을 확인하고 생성이 끝나면 다시 열어줘.');
        const current=currentWorld(api.ctx());
        const link=binding(api.ctx());
        if(current?.id!==s.world?.id||current?.revision!==s.world?.revision||
            ['id','mode','semantic','judge'].some(k=>link[k]!==s.link[k]))throw Error('세계관이 변경됐어. 다시 열어줘.');
    };
    function done(s,message){
        if(!active(s))return;
        closeModal();api.clearView?.();refresh();notify(message);
    }
    function link(s){
        pop('이 채팅의 세계관','<form id="wk-link"><label>세계관'+select('id',Object.fromEntries(s.all.map(w=>[w.id,w.name+' · '+names(w)])),s.world?.id,true)+'</label>'+
            '<label>관리 방식'+select('mode',{auto:modes.auto,detail:modes.detail},s.link.mode,true)+'</label>'+
            note('선택한 책의 공개·화자 허용 항목은 실리태번에서 발동하지 않아도 찾아. 본문에는 최대 2건, 작가에게는 공개 자료만 추가돼.')+
            tick('wk-sem','의미 검색 사용',s.link.semantic)+
            '<small>동기화한 책에서 찾아. 감독을 켜면 매 턴 최근 대화 일부를 실리태번 서버의 로컬 모델에 보내. 실패하면 단어로 찾아.</small>'+
            tick('wk-judge','Jev에 공개 후보 판정 요청',s.link.judge)+
            '<small>Jev 사용 시 공개 발췌 최대 4개를 기존 요청에 포함해. 비용이 달라질 수 있어. 서버 연결은 β5 플러그인이 필요해.</small>'+
            row(button('이 채팅에 적용','apply',true))+'</form>');
        const id=q('#wk-link [name=id]');
        if(id)id.onchange=()=>{q('#wk-sem').checked=false;q('#wk-judge').checked=false;};
    }
    async function books(s,fresh){
        pop(fresh?'새 세계관':'로어북 관리',empty('실리태번 로어북을 확인하고 있어.'));
        const w=fresh?null:s.world;
        const choices=await listBooks(s.c).catch(()=>null);
        if(!present(s))return;
        if(!choices)throw Error('로어북 목록을 열지 못했어. 실리태번 연결을 확인해줘.');
        s.target=w;
        s.books=choices.slice();
        for(const name of w?.books||[])if(!s.books.some(b=>b.name===name))s.books.push({name,missing:true});
        const picked=b=>w?w.books.includes(b.name):!!b.linked;
        s.books.sort((a,b)=>Number(picked(b))-Number(picked(a))||Number(b.linked)-Number(a.linked));
        pop(fresh?'새 세계관':'로어북 관리','<form id="wk-books"><label>세계관 이름<input name="name" type="text" maxlength="80" value="'+e(w?.name||s.books.find(b=>b.linked)?.name||'')+'"></label>'+
            note('연결한 책은 원본 그대로 읽어. 공개·화자 허용 태그가 있는 일반 항목은 미발동 상태에서도 본문에 쓰일 수 있어. '+(w?'변경은 이 세계관을 쓰는 모든 채팅에 적용돼.':'저장하면 이 채팅에 자동 모드로 연결돼.'))+
            '<div class="wk-books">'+(s.books.map((b,i)=>'<div>'+tick('wk-pick-'+i,b.name+(b.missing?' · 찾지 못함':b.linked?' · 연결됨':''),picked(b))+
            tick('wk-open-'+i,'태그 없는 일반 항목도 공개 허용',w?.publicBooks.includes(b.name))+'</div>').join('')||empty('로어북이 없어도 직접 설정을 등록할 수 있어.'))+'</div>'+
            '<small>공개 허용은 이후 추가되는 항목에도 적용돼. 비밀이 섞인 책은 체크하지 말고 분석 화면에서 필요한 항목만 등록해줘. 비공개 표시·복잡한 발동 조건은 계속 제외돼.</small>'+
            row(button(fresh?'저장하고 연결':'변경 저장','saveBooks',true))+'</form>');
        s.books.forEach((_,i)=>{
            const pick=q('#wk-pick-'+i),allow=q('#wk-open-'+i);
            if(pick&&allow){
                pick.onchange=()=>{if(!pick.checked)allow.checked=false;};
                allow.onchange=()=>{if(allow.checked)pick.checked=true;};
            }
        });
    }
    async function persistBooks(s){
        const selected=s.books.filter((_,i)=>q('#wk-pick-'+i).checked).map(b=>b.name);
        const allowed=s.books.filter((b,i)=>selected.includes(b.name)&&q('#wk-open-'+i).checked).map(b=>b.name);
        const saved=await saveWorld(s.c,{...s.target,name:q('#wk-books [name=name]').value,books:selected,publicBooks:allowed});
        if(!present(s))return;
        if(!s.target){
            try{await bindWorld(s.c,{mode:'auto',id:saved.id});}
            catch{return done(s,'계정 저장 요청 완료 · 채팅 연결 실패. 선택에서 다시 연결해줘.');}
        }
        done(s,'저장 요청 완료 · 분석에서 참조할 설정을 확인해줘.');
    }
    function rules(s,reveal=false){
        s.show=reveal||api.options().spoilers==='off';
        pop('직접 설정',note('상세 모드에서만 적용해. 내용은 계정 설정에 평문으로 저장돼. 이 채팅만의 변화는 시간과 장소, 서사 기록에 추가해줘.')+
            row(button('설정 추가','add',true)+(s.show?'':button('가린 항목 열람','revealRules')))+
            (s.world.rules.map((r,i)=>s.show||r.scope==='public'?line(r.title,scopes[r.scope]+' · '+(r.when||'매 턴 후보'),'atlas:rule-'+i):'').join('')||empty('표시할 설정이 없어.')));
    }
    function edit(s,r={},source){
        s.rule=r;s.origin=source||r.source;
        const excerpt=source&&s.index?.rows.find(v=>v.digest===source.digest)?.text;
        pop(r.id?'설정 수정':'설정 추가','<form id="wk-rule">'+
            (s.origin?note('근거 · '+s.origin.book+' #'+s.origin.uid+' · 원문이 바뀌거나 연결이 해제되면 사용을 보류해.'):'')+
            (excerpt?'<details class="hints"><summary>원문 확인 · 360자 이내로 정리</summary><div class="body">'+e(excerpt)+'</div></details>':'')+
            '<label>제목<input type="text" name="title" maxlength="80" value="'+e(r.title)+'"></label>'+
            '<label>분류'+select('kind',options(categories),r.kind||'기타',true)+'</label>'+
            '<label>설정 본문<textarea name="text" maxlength="360">'+e(r.text)+'</textarea></label>'+
            '<label>적용 단어<input type="text" name="when" maxlength="120" placeholder="쉼표로 구분 · 비워두면 매 턴 후보" value="'+e(r.when)+'"></label>'+
            '<label>공개 범위'+select('scope',scopes,r.scope||'private',true)+'</label>'+
            '<label>지정 화자의 정확한 이름<input type="text" name="actor" maxlength="80" value="'+e(r.actor)+'"></label>'+
            note('상세 모드에서 공개 설정은 작가와 본문, 화자 한정 설정은 해당 화자의 본문에만 추가돼. 비밀·명령 표현은 제외될 수 있어.')+
            row(button('저장','saveRule',true)+button('목록','rulesBack'))+'</form>');
    }
    async function persistRule(s){
        const data=Object.fromEntries(new FormData(q('#wk-rule')));
        if(data.scope!=='actor')data.actor='';
        if(!data.title.trim()||!data.text.trim())throw Error('제목과 본문을 입력해줘.');
        const next={...s.rule,...data,source:s.origin};
        const rules=s.world.rules.slice();
        if(s.rule.id)rules[rules.findIndex(r=>r.id===s.rule.id)]=next;
        else rules.push(next);
        await saveWorld(s.c,{...s.world,rules});
        done(s,s.link.mode==='detail'?'설정 저장 요청 완료':'저장 요청 완료 · 변경에서 상세 모드를 선택해줘.');
    }

    function overview(s){
        const x=s.index,pub=x.rows.filter(r=>r.access==='public'),ready=pub.filter(r=>r.tags).length;
        const waiting=x.rows.filter(r=>r.access==='unknown').length;
        const stale=x.custom.filter(r=>r.stale).length;
        pop(s.world.name,row(tag('로어북 '+x.books.length+'권',true)+tag('검토 '+x.rows.length+'건'))+
            '<div class="wk-summary">'+[['공개',pub.length],['화자 한정',x.rows.filter(r=>r.access==='actor').length],['열람 전용',waiting],['보호·제외',x.rows.filter(r=>r.access==='private').length]].map(([t,n])=>'<div>'+e(t)+'<b>'+n+'</b></div>').join('')+'</div>'+
            '<p>이번 기기에서 새로 판독한 항목 '+x.changed+'건'+(x.removed?' · 이전 목록에서 빠진 항목 '+x.removed+'건':'')+'</p>'+
            (x.missing.length?note('불러오지 못한 책 · '+x.missing.join(', ')):'')+
            (x.skipped?note('5,000건 한도 초과 · 제외 '+x.skipped+'건'):'')+
            (stale?note('원문 변경으로 보류 중 · '+stale+'건. 이전 설정은 보관만으로 바꾸고 새 원문에서 다시 등록해줘.'):'')+
            row(button('설정 찾아보기','browse',true)+button('다시 분석','scan'))+
            '<hr class="sep"><h3>검색 보강</h3>'+
            empty('기본 검색은 추가 호출이 없어. 아래 작업은 공개 항목의 앞 1,800자까지 사용하고 완료한 항목은 건너뛰어.')+
            line('AI 분류 · '+ready+' / '+pub.length+'건','기존 AI로 분류와 검색어 보강','atlas:ai')+
            line('의미 검색 동기화','실리태번 서버에서 로컬 임베딩 준비','atlas:vector')+
            '<small>최근 대화로 의미 검색을 하려면 세계관 변경에서 켜줘.</small>');
    }
    function browse(s,page=0){
        const rows=s.index.rows;
        const st=s.search||{query:'',kind:'',scope:''};s.search=st;
        const ids=[];
        rows.forEach((r,i)=>{
            if(r.access==='private'||r.access==='actor'||(st.scope&&st.scope!==r.access)||(st.kind&&st.kind!==r.kind))return;
            if(st.query&&![r.title,r.book,r.text,...(r.tags||[])].some(t=>t.toLowerCase().includes(st.query.toLowerCase())))return;
            ids.push(i);
        });
        s.page=page;
        const pages=Math.ceil(ids.length/15);
        pop('설정 찾아보기','<form id="wk-search"><label>검색<input type="text" name="query" placeholder="제목, 로어북, 본문, 검색어" value="'+e(st.query)+'"></label>'+
            '<div class="wk-select">'+select('kind',{'':'모든 분류',...options(categories)},st.kind,true)+
            select('scope',{'':'전체 범위',public:'공개',unknown:'열람 전용'},st.scope,true)+'</div>'+
            row(button('찾기','find',true)+button('분석으로','back'))+'</form>'+
            '<small>공개·열람 전용 중 '+ids.length+'건 · 분류는 추정이야.</small>'+
            ids.slice(page*15,page*15+15).map(i=>{
                const r=rows[i];return line(r.title,r.book+' #'+r.uid+' · '+r.kind+' · '+access[r.access],'atlas:source-'+i);
            }).join('')+two(page?button('이전','prev'):'',pages?'<span>'+(page+1)+' / '+pages+'</span>':'',page+1<pages?button('다음','next'):''));
    }
    function detail(s,n){
        const r=s.index.rows[n];
        if(!r||!['public','unknown'].includes(r.access))return;
        pop(r.title,row(tag(r.kind)+tag(access[r.access],true))+'<small>'+e(r.book)+' #'+e(r.uid)+'</small>'+
            (r.tags?note('AI 검색어 · '+r.tags.join(', ')+'\n분류 근거 · '+r.proof):'')+
            '<div class="body">'+e(r.text)+'</div>'+
            row(button('목록','list')+(r.digest?button('직접 설정으로 등록','copy-'+n,true):''))+
            (!r.digest?empty('근거 연결은 HTTPS 또는 로컬 주소에서 가능해.'):''));
    }
    function confirm(s,ai){
        const x=s.index;
        if(x.missing.length||x.skipped)throw Error('누락된 책이나 초과 항목이 있어. 연결을 확인하고 다시 분석해줘.');
        const total=ai?aiItems(x).length:vectorItems(x).length;
        if(!total&&ai)throw Error('분류할 공개 항목이 없어. 공개 여부와 HTTPS 또는 로컬 주소를 확인해줘.');
        pop(ai?'AI 분류':'의미 검색 동기화',note('공개 항목 '+total+'건 · 항목당 앞 1,800자까지')+
            (ai?'<p>기존 AI에 한 번에 최대 4건을 보내. 요금이 발생할 수 있어. 분류·검색어·인용 위치는 이 브라우저에 저장해. 원문을 대신하지 않아.</p>'+
            '<label>이번에 사용할 최대 호출 횟수'+select('limit',{1:'1회 · 최대 4건',3:'3회 · 최대 12건',10:'10회 · 최대 40건'},'3',true)+'</label>':
            '<p>실리태번 서버에 검색용 원문과 벡터가 남아. 최초 모델 다운로드와 기기 부하가 발생할 수 있어. 현재 모델의 이전 색인에서 빠진 항목을 정리해. 다른 모델의 색인은 남아.</p>'+
            (!total?note('현재 공개 항목이 없어. 이 세계관의 현재 모델 색인을 비우게 돼.'):''))
            +empty('중지해도 이미 보낸 요청은 처리될 수 있어. 다음 실행 때 완료된 묶음은 재사용해.')+
            row(button('돌아가기','back')+button(ai?'분류 시작':'동기화 시작',ai?'runAI':'runVec',true)));
    }
    async function run(s,op){
        const control=task=new AbortController(),signal=control.signal;
        const ai=op==='runAI',scan=op==='scan';
        const limit=ai?Number(q('[name=limit]').value):0;
        pop(scan?'세계관 분석':ai?'AI 분류':'의미 검색 동기화','<p id="wk-progress" role="status">원문 확인 중…</p>'+row(button('중지','stop')));
        const onProgress=({done,total,calls})=>{
            if(present(s)&&!signal.aborted)q('#wk-progress').textContent=done+' / '+total+(calls?' · AI '+calls+'회':'');
        };
        try{
            const x=await scanWorld(s.c,s.world,{signal,onProgress});
            if(!present(s))return;
            assertCurrent(s);
            if(!scan){
                if(x.missing.length||x.skipped||x.changed||x.removed)throw Error('원문이나 목록이 달라졌어. 다시 분석한 뒤 시작해줘.');
                if(ai)await classify(s.world.id,aiItems(x),{signal,onProgress,limit,generate:req=>{
                    assertCurrent(s);return api.indexRequest(req,signal);
                }});
                else await syncVectors(s.c,s.world.id,vectorItems(x),{signal,onProgress});
            }
            s.index=ai?await scanWorld(s.c,s.world,{signal}):x;
            if(present(s)){overview(s);if(!scan)notify(ai?'이번 분류 완료 · 남은 항목은 이어서 처리할 수 있어.':'동기화 완료');}
        }catch(err){
            if(present(s)){
                pop('세계관 분석',empty(signal.aborted?'작업을 중지했어.':err.message)+row(button('다시 분석','scan',true)));
            }
        }finally{if(task===control)task=null;}
    }
    let writing=false;
    async function action(op){
        if(op==='stop'){task?.abort();return;}
        if(writing||task)return;
        const start=['new','edit','link','off','rules'].includes(op)||op==='scan'&&!q('#modal').open;
        const s=start?begin():session;
        if(!active(s))return;
        if(op==='link')return link(s);
        if(op==='new'||op==='edit')return books(s,op==='new');
        if(op==='rules'||op==='rulesBack'||op==='revealRules')return rules(s,op==='revealRules'||s.show);
        if(op==='add')return edit(s);
        if(op.startsWith('rule-')){
            const r=s.world.rules[Number(op.slice(5))];
            if(r&&(r.scope==='public'||s.show))return edit(s,r);
            return;
        }
        if(op==='back')return overview(s);
        if(op==='browse')return browse(s);
        if(op==='find'){s.search=Object.fromEntries(new FormData(q('#wk-search')));return browse(s);}
        if(op==='prev'||op==='next'||op==='list')return browse(s,s.page+(op==='list'?0:op==='next'?1:-1));
        if(op.startsWith('source-'))return detail(s,Number(op.slice(7)));
        if(op.startsWith('copy-')){
            const r=s.index.rows[Number(op.slice(5))];
            if(!r?.digest||!['unknown','public'].includes(r.access))return;
            const keys=[];
            for(const key of r.keys){
                if([...keys,key].join(', ').length>120)break;
                keys.push(key);
            }
            return edit(s,{title:r.title,kind:r.kind,text:r.text.length<=360?r.text:'',when:keys.join(', ')},
                {book:r.book,uid:r.uid,digest:r.digest});
        }
        if(op==='ai'||op==='vector')return confirm(s,op==='ai');
        assertCurrent(s);
        if(['scan','runAI','runVec'].includes(op))return run(s,op);
        writing=true;
        try{
            if(op==='saveBooks')return await persistBooks(s);
            if(op==='saveRule')return await persistRule(s);
            if(op==='off'||op==='apply'){
                const next=op==='off'?{mode:'basic'}:{id:q('#wk-link [name=id]').value,mode:q('#wk-link [name=mode]').value,
                    semantic:q('#wk-sem').checked,judge:q('#wk-judge').checked};
                await bindWorld(s.c,next);
                done(s,op==='off'?'연결 해제 · 기존 설정과 기록은 유지했어.':'이 채팅에 세계관을 연결했어.');
            }
        }finally{writing=false;}
    }
    return {action,reset};
}
