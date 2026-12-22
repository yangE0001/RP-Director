import {I} from './studio-theme.js';
import {e,btn,card,head,row,two,empty,tag,setting,stripScores,line} from './studio-elements.js';
import {preferences,costLabel,isJev} from './preferences.js';
import {controls,usesWriter} from './studio-settings.js';
import {metrics} from './diagnostics.js';
import {categories,formatTimes,worldSummary} from './observations.js';
import {isVoicePin} from './voice.js';

function presetDescription(s){
    return [controls.mode[1][s.mode],usesWriter(s)&&'작가',s.enabled?'자동 켜기':'수동 켜기'].filter(Boolean).join(' · ');
}
function shortcutButton(title,icon,action,on,caption){
    return '<button type="button" class="take '+(on?'live':'')+'" data-act="'+action+'" aria-pressed="'+on+'">'+
        '<span>'+I(icon)+e(title)+'</span><b>'+e(caption)+'</b></button>';
}
export function miniPanel(c,d,s,v,skipped){
    const p=preferences(c),writer=usesWriter(s)&&s.enabled;
    const last=v||d.logs[0];
    const caption=writer?'사용 중':s.writer?(usesWriter(s)?'감독 대기':'연결 필요'):'꺼짐';
    const message=last?.brief||last?.summary||last?.notes?.join(' · ')||'첫 턴을 생성하면 이곳에 연출 요약이 표시돼.';
    const controlsHtml=['mode',...(isJev(s)?['combine']:[]),...(usesWriter(s)?['writerTimeout']:[]),'intensity','freedom','spoilers'].map(k=>setting(s,k)).join('');
    return '<div class="stack quick">'+
        card(two('<h2>미니 감독</h2>','<span class="cap">SC. '+String(d.turns).padStart(3,'0')+'</span>')+
        '<div class="takeActions">'+shortcutButton('이 채팅 감독',0,'set:enabled',s.enabled,s.enabled?'켜짐':'꺼짐')+
        shortcutButton('작가 모드',5,'writer',writer,caption)+'</div>'+
        '<div class="miniStatus">'+e(controls.mode[1][s.mode])+' · '+(s.enabled?'':'켜면 ')+e(costLabel(s))+'</div>'+
        (!s.enabled&&p.selected?btn(e(p.scope)+' 기본값으로 켜기 '+I(20),'activate','primary apply'):'')+
        (s.writer&&!usesWriter(s)?btn('작가 설정 끄기','set:writer','route'):'')+
        (s.enabled&&last?'<div class="miniBrief">'+e(message)+'<small>'+e(stripScores(last))+'</small></div>'+guardAlert(last.guard)+worldAlert(last.world):'')+
        '<div class="takeTools">'+btn(skipped?'생략 취소':'한 턴 생략','skip','btn')+btn('재분석','preview','btn')+
        btn(v?'현재 분석':'로그',v?'latest':'tab:7','btn')+'</div>','quickTop')+
        card(two('<h3>빠른 설정</h3>',btn('기본값 관리'+I(8),'defaults','route'))+controlsHtml+
        '<small>선택한 AI에 최근 대화를 보내면 요금이 들 수 있어. 작가 모드는 카드와 기록 일부도 보내. 가족관계·생사 지침은 장면에 맞춰 골라.</small>','quickFields')+
        '</div>';
}
export function defaultPanel(c,s){
    const p=preferences(c);
    return card(head(6,'채팅 기본값')+
        '<div class="quote">'+(p.selected?e(p.scope+' · '+presetDescription(p.selected)):'저장한 기본값 없음')+'</div>'+
        empty('새 채팅은 캐릭터 설정을 우선해. 기존 채팅의 설정과 서사 기록은 그대로 남아.')+
        row(btn('기본값 관리','defaults','btn')+(p.selected?btn('이 채팅에 적용','apply','primary'):''))+
        '<small>현재 설정 기준 · '+e(costLabel(s))+'</small>');
}
export function defaultDialog(c,s){
    const p=preferences(c);
    if(!p.available)return empty('이 환경에서는 실리태번 기본값 저장 기능을 사용할 수 없어.');
    const section=(scope,title,entry)=>'<section class="defaults">'+
        two('<b>'+e(title)+'</b>',entry?tag(entry.enabled?'자동 켜기':'수동 켜기',entry.enabled):tag('미지정'))+
        (entry?'<p>'+e(presetDescription(entry))+'</p>':'')+
        '<label><input type="checkbox" id="auto-'+scope+'" '+(entry?.enabled?'checked':'')+'> 새 채팅에서 감독 자동 켜기</label>'+
        row(btn('현재 설정 저장','saveDefault:'+scope,'primary')+
            (entry?btn('불러오기','apply:'+scope,'btn')+btn('해제','forget:'+scope,'route'):''))+'</section>';
    return '<p>지금 설정을 새 채팅에 복사해. 캐릭터별 설정을 우선하고, 그룹은 공통 설정만 써. API 키와 기록은 복사하지 않아.</p>'+
        '<p class="note">'+e(controls.mode[1][s.mode])+(usesWriter(s)?' · 작가 사용':'')+' · '+e(costLabel(s))+
        '<br>자동으로 켜면 새 채팅의 첫 생성부터 선택한 모델에 대화가 전송되고 비용이 들 수 있어.</p>'+
        (p.key?section('character',c.name2+' 전용',p.character):'')+section('global','전체 공통',p.global)+
        '<small>체크 상태를 바꾼 후 현재 설정 저장을 눌러줘. 불러오기는 현재 채팅의 켜짐 상태를 유지해.</small>';
}

const signalNames={stalled:'서사 정체',decision:'선택 대기',emotional:'감정선',repetition:'반복',descriptive:'과잉 묘사',hook:'반응 여지 부족'};
const scoreOk=x=>Number.isFinite(x)&&x>=0&&x<=1;
export function bars(scores,previous){
    if(!scores||!Object.values(scores).some(scoreOk))return empty('Jev 점수가 없어. 기본 및 기존 AI 모드에서는 장면 요약을 확인해줘.');
    const delta=previous&&Object.values(previous).some(scoreOk);
    return '<div class="measure">'+Object.entries(signalNames).map(([k,label])=>{
        const n=scores[k],ok=scoreOk(n),old=previous?.[k];
        const gap=ok&&scoreOk(old)?Math.round((n-old)*100):null;
        const change=gap===null?'–':gap===0?'±0.00':(gap>0?'+':'−')+(Math.abs(gap)/100).toFixed(2);
        return '<div class="signal '+(delta?'diff':'')+'"><span>'+label+'</span>'+
            '<div class="bar"><b style="width:'+(ok?n*100:0)+'%;opacity:'+(n>=.6?1:.72)+'"></b></div>'+
            '<time>'+(ok?n.toFixed(2):'–')+'</time>'+(delta?'<small>'+change+'</small>':'')+'</div>';
    }).join('')+(delta?'<small>오른쪽은 같은 화자의 직전 판독 대비 변화야.</small>':'')+'</div>';
}
// Only enum labels and aggregate counts belong in the continuity report.
const count=n=>Number.isSafeInteger(n)&&n>0?n:0;
// Older logs don't report how many facts entered the instructions.
const recorded=n=>Number.isSafeInteger(n)&&n>=0;
function guardLabel(g){
    if(g?.status==='conflict')return '설정 충돌 의심';
    if(g?.status==='review')return '설정 확인 필요';
    if(g?.status==='pending')return '출력 대기';
    if(g?.status==='clear'&&count(g.known))return '충돌 표현 미감지';
    return '생사 미검증';
}
export function guardWarning(g){
    return g?.status==='conflict'||g?.status==='review'?guardLabel(g):'';
}
export function guardAlert(g){
    const label=guardWarning(g);
    return label?'<span class="guardAlert" role="status">'+label+(g.held?' · 자동 기록 보류':'')+'</span>':'';
}
export function worldAlert(value){
    return worldSummary(value)?.conflicts.length?'<span class="guardAlert">세계 설정 확인</span>':'';
}
function worldPanel(value){
    const w=worldSummary(value);
    if(!w)return '';
    const labels={conflicts:'차이 발견',uncertain:'판단 보류',matched:'일치'};
    const rows=Object.keys(labels).filter(k=>w[k].length)
        .map(k=>labels[k]+' · '+w[k].map(x=>categories[x]).join(', '));
    if(!rows.length)return '<p class="execution">세계 설정 · 직접 대조할 항목이 없어.</p>';
    return '<section class="guard'+(w.conflicts.length?' warn':'')+'"><b>세계 설정 대조</b><small>'+
        rows.join('<br>')+'</small><details data-section="world"><summary>대조 범위</summary>'+
        '<small>활성 로어북과 답변 본문에서 같은 대상의 수치와 일부 명시된 속성을 비교해. 인용·소문이나 근거가 엇갈리면 판단을 보류해. 시점에 따라 달라질 수 있어. 이 표시만으로 기록을 중단하거나 수정하지 않아.</small></details></section>';
}
function continuity(g,detailsNow){
    if(!g)return '';
    const flag=guardWarning(g);
    const claim=g.reason==='death'?'사망':g.reason==='alive'?'생존':g.reason==='relationship'?'가족관계':'가족관계·생사';
    const delivery=g.delivery==='seen'?'조립된 프롬프트에서 보호 지침 확인':
        g.delivery==='missing'?'조립된 프롬프트에서 보호 지침을 찾지 못했어.':'보호 지침 조립 여부 미확인';
    const details=[
        '로어북 검토 '+count(g.scanned)+'건'+(recorded(g.evidence)?' · 근거로 쓴 항목 '+g.evidence+'건':''),
        '기기에서 대조한 설정 · 활성 로어북 '+count(g.active)+'건 · 미발동 '+count(g.loaded)+'건 · 카드 '+count(g.card)+'건',
        '생사 명시 '+count(g.known)+'건'+(recorded(g.history)?' · 이 중 사건 서술에서 확인한 생사 '+g.history+'건':''),
        count(g.ambiguous)&&'근거가 모호한 항목 '+count(g.ambiguous)+'건',
        g.overflow&&'로어북의 토큰 예산을 초과했어.',
        recorded(g.used)&&(g.used?'보호 지침에 넣은 개별 설정 '+g.used+'건':'개별 설정 0건 · 일반 보호 지침만 작성했어.'),
        delivery,
        count(g.originalChecked)?'보호에 쓴 활성 항목 원문과 일치 '+count(g.originalFound)+' / '+count(g.originalChecked)+'건 · 변환·생략 시 일치하지 않을 수 있어.':
            '실리태번의 로어북 원문 전달 여부는 별도 확인이 필요해.',
        g.shared&&'기존 AI에도 보호 지침을 보냈어.',
        count(g.filtered)&&'연출·기록 후보 '+count(g.filtered)+'건 제외',
        '일부 한국어·영어 표현만 대조해. 비유나 인용은 잘못 판단할 수 있어.',
    ].filter(Boolean);
    return '<section class="guard'+(flag?' warn':'')+'">'+
        '<b role="status">가족관계·생사 대조 · '+guardLabel(g)+'</b>'+
        (flag?'<p>'+claim+' 표현을 확인해 줘. '+(g.held?'이번 턴 자동 기록은 보류했어. ':'')+
            '오류라면 실리태번에서 해당 답변을 편집하거나 스와이프해 줘.</p>':'')+
        (detailsNow?.length?'<details data-section="family"><summary>화자 기준 생사 보기</summary><small>'+detailsNow.map(e).join('<br>')+'</small></details>':'')+
        '<details data-section="evidence"><summary>대조 근거와 한계</summary><small>'+details.map(e).join('<br>')+'</small></details></section>';
}
function observationRows(extra={},guard){
    const items=Object.entries(metrics).filter(([k])=>scoreOk(extra[k]));
    if(!items.length)return '';
    const group=(label,entries)=>!entries.length?'':'<h3>'+label+'</h3>'+entries.map(([key,name])=>{
        const value=extra[key];
        const unverified=key==='conflict'&&value===0&&!count(guard?.known);
        const caption=unverified?'미검증':key==='opportunity'?(value?'가능':'보류'):value.toFixed(2);
        return two('<span>'+e(name)+'</span>','<time>'+caption+'</time>');
    }).join('');
    const fromWriter=([k])=>['initiative','rapport','conflict'].includes(k);
    return '<details class="hints" data-section="signals"><summary>추가 판독 · '+items.length+'개</summary>'+
        group('대화에서 계산',items.filter(x=>!fromWriter(x)))+group('작가 AI 추정 · 출력 전',items.filter(fromWriter))+
        '<small>이전 발화 기준 추정치야. 표현 변화는 단어 차이, 행동 다양성은 동작 표현 차이야. 감정 변화는 Jev 감정 점수 차이의 절댓값이야.</small></details>';
}
export function logDetail(v,previous,unmasked=false){
    const times=formatTimes(v.timings);
    const what=v.summary||v.notes?.join(' · ')||'';
    const stats=[Number.isFinite(v.duration)&&'준비 '+v.duration+' ms',Number.isFinite(v.chars)?v.chars+'자':v.prompt&&v.prompt.length+'자',
        v.tokens>0&&'약 '+v.tokens+' 토큰',Number.isFinite(v.refs)&&'공개 참조 '+v.refs+'건'].filter(Boolean);
    const details=[v.location,v.delivery,v.result&&'출력 관찰 · '+v.result,v.review].filter(Boolean).map(e);
    return '<div class="logPanel">'+(v.brief?'<p class="verdict">'+e(v.brief)+'</p>':'')+
        '<p class="execution">'+e(stripScores(v))+'</p>'+
        (times?'<p class="execution">'+e(times)+'</p>':'')+
        (v.library?'<div class="guard"><b>연결 세계관</b><p>검토 '+e(v.library.count)+'건 · 후보 '+e(v.library.candidates)+'건 · 주입문 반영 '+e(v.library.used)+'건</p><small>'+v.library.sources.map(e).join('<br>')+'</small></div>':'')+
        continuity(v.guard,unmasked&&Array.isArray(v.familyDetails)?v.familyDetails:null)+worldPanel(v.world)+bars(v.scores,previous||v.previousScores)+
        (what?'<div class="reasons">'+what.split(' · ').map(t=>tag(t)).join('')+'</div>':'')+
        '<p class="delivery">'+details.join('<br>')+'</p>'+observationRows(v.extra,v.guard)+
        '<div class="counts">'+stats.map(x=>'<span>'+e(x)+'</span>').join('')+'</div>'+
        (v.prompt?'<textarea class="large" readonly id="previewText" aria-label="이번 주입문">'+e(v.prompt)+'</textarea>'+btn('주입문 복사','copy','btn'):
        empty('이전 턴이나 보호 중인 주입문 원문은 여기에서 표시하지 않아.'))+'</div>';
}
export function voicePanel(d,s,profile){
    const pins=d.records.filter(r=>isVoicePin(r)&&r.status==='open'&&r.locked);
    const samples=d.scenes.slice(-8).reverse();
    return card(head(5,'화자 문체')+row(tag(d.actor||'화자 미정',true)+tag(d.info.voiceSource))+setting(s,'styleMode')+
        '<div class="quote">'+e(d.info.styleLabel)+'</div>'+
        empty('최근 같은 화자 본문 '+d.info.samples+'개 · 상태창과 OOC 제외')+
        '<hr class="sep"><h3>프리셋 판독</h3>'+empty(profile.notes.join(' · ')),'sheet')+
        card(head(4,'고정한 문체')+empty('답변 원문은 복사하지 않고 분석한 특징만 기억해. 해제하면 자동 기억으로 돌아가.')+
            pins.map(r=>line(r.actor,r.text,'unpin:'+d.records.indexOf(r),I(4),tag('해제'))).join('')+
            '<details class="hints"><summary>최근 답변에서 표본 선택</summary>'+
            (samples.map(m=>line('#'+(m.index+1)+' · '+m.who,m.title,'scene:'+m.index)).join('')||empty('먼저 인물의 답변을 생성해줘.'))+'</details>');
}
