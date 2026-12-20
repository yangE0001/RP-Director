// Keep style memory in the selected branch. Neither stored profiles nor generated
// pins contain sample text, names of objects, or text extracted from a status panel.
import {prose,visible,styleMetrics} from './prose.js';

const title='문체 표본 고정';
const labels={
    language:{Korean:'한국어',English:'영어','mixed language':'언어 혼용'},
    pov:{'first person':'1인칭','third person':'3인칭'},
    tense:{'past tense':'과거형','present tense':'현재형'},
    dialogue:{'dialogue-led':'대사 중심','narration-led':'서술 중심','mixed dialogue and narration':'대사와 서술 혼합'},
    register:{'polite dialogue':'존댓말','casual dialogue':'반말'},
    rhythm:{'short clauses':'짧은 호흡','measured sentences':'차분한 호흡'},
    paragraphs:{'separate paragraphs':'문단 분리'},
    quotes:{'curly quotes':'둥근따옴표','straight quotes':'직선따옴표','corner quotes':'홑낫표','double corner quotes':'겹낫표'},
    status:{'keep existing status formatting':'상태창 서식 유지'},
    diction:{'varied wording':'다양한 어휘','plain wording':'간결한 어휘'},
    repeated:{'vary recurrent wording':'반복 표현 주의'},
};
const fields=Object.keys(labels);
const allowed=(k,v)=>typeof v==='string'&&Object.hasOwn(labels[k],v);
function describe(profile){
    const keys=fields.filter(k=>allowed(k,profile[k]));
    return {style:keys.map(k=>profile[k]).join(', '),styleLabel:keys.map(k=>labels[k][profile[k]]).join(' · ')};
}
export function sanitizeVoice(p){
    if(p?.version!==1||!Number.isInteger(p.samples)||p.samples<3||p.samples>5)return;
    const out={version:1,samples:p.samples};
    for(const k of fields)if(allowed(k,p[k]))out[k]=p[k];
    if(out.rhythm&&out.dialogue)return out;
}

function repeatsPair(words){
    if(words.length<12)return false;
    const counts=new Map();
    for(let i=1;i<words.length;i++){
        if(words[i-1].length<3||words[i].length<3)continue;
        const pair=words[i-1]+' '+words[i];
        const n=(counts.get(pair)||0)+1;
        if(n>=3)return true;
        counts.set(pair,n);
    }
    return false;
}
function sample(m){
    if(!visible(m)||m.is_user||m.extra?.ooc_chat)return;
    const t=prose(m.mes).slice(0,5000);
    if(t.length<15||!/[\p{L}]/u.test(t))return;
    const s=styleMetrics(t);
    const marks=[['“','”','curly quotes'],['"','"','straight quotes'],['「','」','corner quotes'],['『','』','double corner quotes']];
    const quotes=marks.find(([left,right])=>t.includes(left)&&t.indexOf(right,t.indexOf(left)+1)>=0)?.[2];
    // Only the format's presence is observed. Never use status contents as prose.
    const status=/<(?:status(?:bar|window)?|hud|stats|상태창)(?=[\s>])|\[(?:status|hud|stats|상태창)\]|<(?:summary|div|section)\b[^>]{0,160}(?:status|hud|상태창)|<summary>\s*(?:상태창|status)/iu.test(m.mes.slice(0,65536));
    const words=(t.toLowerCase().match(/[\p{L}]{2,}/gu)||[]).slice(0,60);
    const variety=new Set(words).size/Math.max(1,words.length);
    return {
        language:s.language==='mixed'?'mixed language':s.language,
        pov:s.pov&&s.pov+' person',tense:s.tense&&s.tense+' tense',
        dialogue:s.dialogue>.55?'dialogue-led':s.dialogue<.25?'narration-led':'mixed dialogue and narration',
        register:s.formal===s.casual?'':s.formal?'polite dialogue':'casual dialogue',
        rhythm:s.length<36?'short clauses':'measured sentences',
        paragraphs:s.paras>=3?'separate paragraphs':'',quotes:quotes||'',
        status:status?'keep existing status formatting':'',
        diction:words.length<24?'':variety>.88?'varied wording':variety<.63?'plain wording':'',
        repeated:repeatsPair(words)?'vary recurrent wording':'',
    };
}
function parsedPin(r){
    if(r?.kind!=='style'||r.title!==title||!r.actor||typeof r.text!=='string'||r.text.length>500)return;
    const parts=r.text.split(' · '),p={};
    for(const k of fields){
        const value=Object.keys(labels[k]).find(v=>parts.includes(labels[k][v]));
        if(value)p[k]=value;
    }
    if(p.rhythm&&p.dialogue&&describe(p).styleLabel===r.text)return p;
}
export function isVoicePin(r){return Boolean(parsedPin(r));}
export function voicePin(message){
    const actor=typeof message?.name==='string'?message.name.trim():'';
    const p=sample(message);
    if(!p||!actor||actor.length>80)throw Error('이름이 있는 인물의 RP 본문 15자 이상을 선택해줘.');
    return {kind:'style',actor,title,text:describe(p).styleLabel,status:'open',locked:true};
}

// Only a majority can replace a habit. An isolated outlier cannot overwrite it.
function aggregate(rows,prior){
    if(rows.length<3)return prior;
    const out={version:1,samples:rows.length};
    for(const k of fields){
        const tally=new Map();
        for(const row of rows)tally.set(row[k],(tally.get(row[k])||0)+1);
        const winner=[...tally].find(([,count])=>count>rows.length/2);
        const v=winner?winner[0]:prior?.[k];
        if(allowed(k,v))out[k]=v;
    }
    // A 2:2 split before a profile exists should not pick an arbitrary style.
    return sanitizeVoice(out)||prior;
}
function distance(now,baseline){
    if(!now||!baseline)return;
    let changed=0,total=0;
    for(const k of ['language','pov','tense','dialogue','register','rhythm','paragraphs','quotes','diction']){
        if(!now[k]||!baseline[k])continue;
        const w=['language','pov','tense'].includes(k)?2:1;
        total+=w;
        if(now[k]!==baseline[k])changed+=w;
    }
    if(total>=2)return Math.round(changed/total*100)/100;
}
export function voiceFor(chat,actor,studyResult,state={}){
    const name=String(actor||'').trim();
    const out={...studyResult,voiceSource:'표본 대기',voiceProfile:undefined,drift:undefined};
    if(!name)return out;
    const rows=[];
    for(let i=chat.length-1;i>=Math.max(0,chat.length-40)&&rows.length<5;i--){
        const m=chat[i];
        if(typeof m?.name!=='string'||m.name.trim()!==name)continue;
        const p=sample(m);
        if(p)rows.push(p);
    }
    const pin=state.records?.find(r=>r.actor===name&&r.locked&&r.status==='open'&&isVoicePin(r));
    const pinned=parsedPin(pin);
    const prior=sanitizeVoice(state.logs?.find(l=>l.actor===name&&sanitizeVoice(l.voiceProfile))?.voiceProfile);
    const automatic=aggregate(rows,prior);
    const active=pinned||automatic;
    out.samples=rows.length;
    // Auto-learning is independent so unlocking cannot leave pin data in the baseline.
    out.voiceProfile=automatic;
    out.drift=distance(rows[0],pinned||prior||aggregate(rows.slice(1)));
    if(!active)return out;
    out.voiceSource=pinned?'표본 고정':automatic===prior?'이전 문체 복원':'자동 기억';
    return {...out,...describe(active)};
}
