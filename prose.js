// Never mount user HTML in the document. Remove auxiliary blocks before sampling.
export function visible(m) {
    return Boolean(m && !m.is_system && !m.is_hidden && !m.extra?.is_hidden &&
        !m.extra?.hidden && typeof m.mes === 'string' && m.mes.trim());
}
const excluded = new Set(['ooc','think','thinking','reasoning','analysis','script','style','status','stats',
    'statusbar','statuswindow','inventory','hud','state','상태창','상태','metadata','summary','template']);
const voidTags = new Set(['br','img','hr','input','meta','link','source','wbr']);
const statusTitle = /(?:status(?:[ _-]?(?:panel|window|box|bar|display))?|stats|inventory|character sheet|hud|상태창|소지품|스탯|인벤토리|상태 정보)/iu;
const dropAttribute = /(?:\bhidden\b|aria-hidden\s*=\s*["']?true|display\s*:\s*none|visibility\s*:\s*hidden|(?:class|id|data-type)\s*=\s*["']?[^>]{0,128}?(?:\b(?:ooc|stats|hud|inventory|reasoning)\b|status|상태창))/iu;
function stripTags(input) {
    let blocked='',depth=0,offset=0;
    const parts=[];
    for(const match of input.matchAll(/<(\/?)\s*([a-zA-Z가-힣][\w가-힣:-]*)(?:\s[^<>]{0,1500}?)?\/?\s*>/gu)){
        const [tag,close,raw]=match, name=raw.toLowerCase().replace(/[-_]/g,'');
        if(!blocked)parts.push(input.slice(offset,match.index));
        offset=match.index+tag.length;
        if(blocked){
            if(name===blocked){
                if(close && --depth===0)blocked='';
                else if(!close&&!tag.endsWith('/>'))depth++;
            }
            continue;
        }
        if(/^(p|div|li|br|tr|hr|section|details|summary)$/.test(name))parts.push('\n');
        if(close||voidTags.has(name)||tag.endsWith('/>'))continue;
        const summary=name==='details'&&input.slice(offset,offset+256).match(/^\s*<summary\b[^>]*>([^\n]{0,160}?)<\/summary>/i);
        if(excluded.has(name)||dropAttribute.test(tag)||(summary&&statusTitle.test(summary[1]))){
            blocked=name;depth=1;
        }
    }
    if(!blocked)parts.push(input.slice(offset));
    return parts.join('');
}
// Strip balanced inline OOC, including nested citations, and explicit block forms.
// If a closing marker is missing, do not expose trailing notes to providers.
function stripMeta(text){
    const value=text.replace(/\[OOC\][\s\S]*?(?:\[\/OOC\]|$)/giu,' ')
        .replace(/^[ \t]*(?:OOC|메타 지시)[ \t]*[:：].*$/gimu,' ');
    const start=/[\[(]\s*(?:OOC\b|작가의? 말|오너|메타 지시)/giu;
    let m,pos=0,out='';
    while((m=start.exec(value))){
        const open=value[m.index],close=open==='('?')':']';
        const double=m.index>pos && value[m.index-1]===open;
        out+=value.slice(pos,m.index-Number(double))+' ';
        let end=start.lastIndex,depth=1;
        while(end<value.length&&depth){
            if(value[end]===open)depth++;
            if(value[end]===close)depth--;
            end++;
        }
        if(double&&value[end]===close)end++;
        start.lastIndex=pos=end;
    }
    return out+value.slice(pos);
}
export function prose(value=''){
    if(typeof value!=='string')return '';
    // Bound pathological inputs. Do not sample the tail of an unclosed private block.
    let s=value.slice(0,65536).replace(/\r\n?/g,'\n').replace(/<!--[\s\S]*?(?:-->|$)/g,'');
    s=stripTags(s)
        .replace(/\x60{3}([^\n\x60]*)\n?([\s\S]*?)(?:\x60{3}|$)/g,(_,lang,body)=>{
            if(/^(?:text|plain|txt|rp|markdown|md)?\s*$/i.test(lang) &&
                !statusTitle.test(body.slice(0,48))&&!/^\s*(?:[\[{]|(?:hp|mp|체력)\s*[:：])/iu.test(body))return '\n'+body+'\n';
            return '\n';
        })
        .replace(/\[(?:status|stats|hud|inventory|상태창)\s*\][\s\S]*?(?:\[\/(?:status|stats|hud|inventory|상태창)\]|$)/giu,' ')
        .replace(/^[ \t]*(?:#+[ \t]*)?(?:status(?: window)?|상태창|인벤토리|character stats)[ \t]*[:：]?[ \t]*$[\s\S]*/gimu,'')
        .replace(/&nbsp;/gi,' ').normalize('NFC').replace(/[ \t]+/gu,' ').replace(/ *\n+ */g,'\n').trim();
    return stripMeta(s).replace(/[ \t]+/gu,' ').trim();
}
function clip(text) {
    if(text.length<=600)return text;
    return text.slice(0,190).replace(/[\ud800-\udbff]$/,'')+' … '+text.slice(-407).replace(/^[\udc00-\udfff]/,'');
}
export function recent(chat,limit=6,compact=false){
    const rows=[];
    for(let i=chat.length-1;i>=Math.max(0,chat.length-40)&&rows.length<limit;i--){
        const m=chat[i];
        if(!visible(m)||m.extra?.ooc_chat)continue;
        const text=prose(m.mes);
        if(text)rows.unshift({role:m.is_user?'user':'character',name:String(m.name??'').slice(0,50),text:compact?clip(text):text});
    }
    return rows;
}
export function scene(chat){
    const rows=recent(chat,6,true);
    while(rows.length>1 && JSON.stringify(rows).length>12000)rows.shift();
    return rows;
}

// Aggregate one vote per complete reply so one verbose outlier cannot dominate.
const median=nums=>nums.sort((a,b)=>a-b)[Math.floor(nums.length/2)];
export function styleMetrics(text){
    const quotes=[...text.matchAll(/[“"「『]([^”"」』\n]{1,1500})[”"」』]/gu)].map(x=>x[1]);
    const spoken=quotes.join(' ');
    const narration=text.replace(/[“"「『][^”"」』\n]{1,1500}[”"」』]/gu,' ');
    const matches=(t,re)=>(t.match(re)||[]).length;
    const ko=matches(text,/[가-힣]/gu),en=matches(text,/[a-z]/giu);
    const first=matches(narration,/\b(?:I|my|mine|me)\b|(?:^|\s)(?:나는|난|내가|나를|내게|저는|제가)\s/giu);
    const third=matches(narration,/\b(?:he|she|they|his|her|their)\b|(?:^|\s)(?:그|그녀|그들)(?:는|가|의|이)\s/giu);
    const past=matches(narration,/\b(?:was|were|had|did|said|\w{3,}ed)\b|(?:었|았|했|였|봤|갔|났|왔|췄|렸|졌|섰)다/giu);
    const present=matches(narration,/\b(?:is|are|has|does|says|looks|asks|tells)\b|(?:는다|한다|이다|있다|린다|본다)/giu);
    const rhythm=text.split(/[.!?。？！\n]+/u).map(x=>x.trim().length).filter(n=>n>3);
    return {
        language:ko+en<10?'':ko>2*en?'Korean':en>3*ko?'English':'mixed',
        pov:first>third?'first':third>first?'third':'',
        tense:past>present?'past':present>past?'present':'',
        dialogue:spoken.length/text.length,paras:text.split('\n').length,
        length:median(rhythm)||0,formal:/(?:요|죠|니다|[습합답입십됩갑옵립]니까)(?:[.!?…]|$)/u.test(spoken),
        casual:/(?:잖아|거야|할래|됐어|었어|았어|이야|하자|갈까|마라|해라|했어|할게|있어|없어|겠어|는데|는구나)(?:[.!?…]|$)/u.test(spoken),
    };
}
export function profileStyle(samples){
    const rows=samples.map(m=>m.text.slice(0,5000)).filter(t=>t.length>=15).map(styleMetrics);
    const out={samples:rows.length,style:'',styleLabel:'분석 대기 · 같은 화자의 본문 3개 필요'};
    if(rows.length<3)return out;
    const eng=[],ko=[];
    const vote=(key,opts)=>{
        const hit=Object.keys(opts).find(v=>rows.filter(r=>r[key]===v).length>rows.length/2);
        if(hit){eng.push(opts[hit][0]);ko.push(opts[hit][1]);}
    };
    vote('language',{Korean:['Korean','한국어'],English:['English','영어'],mixed:['mixed language','언어 혼용']});
    vote('pov',{first:['first person','1인칭'],third:['third person','3인칭']});
    vote('tense',{past:['past tense','과거형'],present:['present tense','현재형']});
    const ratio=median(rows.map(r=>r.dialogue));
    if(ratio>.55){eng.push('dialogue-led');ko.push('대사 중심');}
    else if(ratio<.25){eng.push('narration-led');ko.push('서술 중심');}
    else {eng.push('mixed dialogue and narration');ko.push('대사와 서술 혼합');}
    if(rows.filter(r=>r.formal).length>rows.length/2){eng.push('polite dialogue');ko.push('존댓말');}
    const short=median(rows.map(r=>r.length))<36;
    eng.push(short?'short clauses':'measured sentences');ko.push(short?'짧은 호흡':'차분한 호흡');
    if(median(rows.map(r=>r.paras))>=3){eng.push('separate paragraphs');ko.push('문단 분리');}
    return {...out,style:eng.join(', '),styleLabel:ko.join(' · ')};
}
