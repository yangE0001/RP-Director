// Only the extension's own extra hints are affected. ST's original world info is read-only.
const normalize = value => String(value??'').normalize('NFKC').toLowerCase().trim();
const stop = new Set('the but and with for from are that have was this your you his she her they their will can what how there into only about would some like them had one has out him when where were while 하고 있는 있다 그가 그는 그녀 그녀가 그녀는 내가 나는 우리 지금 그냥 다시 정말 여기 했다 하는 그래 이거 그런 무슨 어떤 것을 있다 없다 있는 싶은 너무'.split(' '));
function words(text){
    const keys=normalize(text).match(/[\p{L}\p{N}]+/gu)||[];
    const result=new Set();
    for(let key of keys){
        if(stop.has(key))continue;
        if(/^[가-힣]{3,}$/u.test(key))key=key.replace(/(?:에서는|에서도|으로는|으로도|에게는|에게도|에서|에게|까지|으로|이나|로는|로도|에는|에도|부터|한테|은|는|을|를|이|가|에|와|과|도|의|로)$/u,'');
        if(key.length>=(/[가-힣]/u.test(key)?2:3)&&!stop.has(key))result.add(key);
    }
    return result;
}
function scope(entry,actor){
    const comment=normalize(entry.comment);
    if(/\[\s+rp\b|\[rp\s+:/u.test(comment))return 'blocked';
    // A trigger cannot override a confidentiality marker in the memo.
    const label=comment.replace(/\[rp:[^\]]+\]/gu,'');
    if(unsafe.test(label)||confidential.test(label))return 'blocked';
    const tags=[...comment.matchAll(/\[rp:([^\]]+)\]/gi)];
    if(!tags.length)return /\[rp:/i.test(comment)?'blocked':'unknown';
    if(tags.length!==1||(comment.match(/\[rp:/gi)||[]).length!==1)return 'blocked';
    const tag=normalize(tags[0][1]);
    if(tag==='public')return 'public';
    if(tag.startsWith('actor=')&&!/[\[\]{}]/u.test(tag)){
        const names=tag.slice(6).split('|').map(normalize);
        if(names.every(Boolean)&&names.includes(normalize(actor)))return 'actor';
    }
    return 'blocked';
}
function eligible(entry){
    // Do not second-guess ST's trigger rules for nonstandard entries.
    return entry.key?.length && !entry.caseSensitive && entry.scanDepth==null && !entry.constant && !entry.vectorized && !entry.group &&
        !entry.sticky && !entry.cooldown && !entry.delay && !entry.delayUntilRecursion &&
        !entry.excludeRecursion && !entry.preventRecursion &&
        !entry.triggers?.length && !entry.characterFilter?.names?.length && !entry.characterFilter?.tags?.length &&
        !entry.keysecondary?.length && !entry.decorators?.length && !entry.outletName &&
        (entry.position==null || [0,1].includes(entry.position)) &&
        (entry.probability==null || Number(entry.probability)===100) &&
        !entry.key.some(k=>typeof k!=='string'||!k.trim()||k.trim().startsWith('/')||/[{}]/u.test(k));
}
// These are deliberately sparse lexical bridges, not a translator. One concept
// counts once even when its Korean and English variants co-occur.
const aliases=new Map();
for(const group of [
    'crew sailor sailors crewman crewmen 선원 뱃사람 선원들',
    'ship vessel shipboard 선박 함선',
    'port harbor harbour dock wharf 부두 항구 선착장',
    'rope rigging 밧줄 로프 삭구',
    'storm tempest 폭풍 폭풍우 풍랑',
    'rescue rescued saved saving 구조 구해 구한 구했던 구해준 구했다 살려준',
    'captain skipper 선장 선장님', 'lighthouse beacon 등대',
    'meeting appointment rendezvous 만남 회의 미팅',
    'promise promised vow 약속 맹세', 'letter envelope 편지 봉투',
    'office workplace 사무실 직장', 'hospital clinic 병원 의원',
    'doctor physician 의사', 'school 학교', 'station 역 정거장',
    'knife blade 단검 칼', 'blood bloody 피 핏자국 혈흔',
    'witness eyewitness 목격자 증인', 'detective 형사 탐정',
    'key 열쇠', 'door doors doorway 문 문틀 출입문', 'window 창문',
    'library 도서관', 'book 책 도서', 'market marketplace 시장',
    'shore coast beach 해변 해안', 'east eastern 동쪽 동부', 'west western 서쪽 서부',
    'north northern 북쪽 북부', 'south southern 남쪽 남부',
]){
    const terms=group.split(' ');
    for(const term of terms)aliases.set(term,'@'+terms[0]);
}
function cues(text){
    const result=new Set();
    for(const word of words(text))result.add(aliases.get(word)??word);
    if(/(?:물|바다|강|호수)에(?:서)?\s*(?:빠[졌진지]|떨어|추락)|\boverboard\b|\bfell (?:in|into) (?:the )?(?:sea|water|river|lake)\b/u.test(text))result.add('@overboard');
    if(result.has('@overboard')&&/\b(?:sailor|crewman|man|woman|person)\b|그\s*(?:사람|인간|선원)/u.test(text))result.add('@person');
    if(/\bhemp line\b/u.test(text))result.add('@rope');
    for(const [,word] of text.matchAll(/(?:^|[^가-힣])(책|문|칼|피|역)(?:은|는|이|가|을|를|에|에서|의|로|으로|도)?(?=$|[^가-힣])/gu))result.add(aliases.get(word));
    return result;
}
function matchesKey(text,key){
    // Avoid Latin substring hits such as Ann in a banner. Korean particles
    // attach directly to the preceding noun.
    if(!/^[\x20-\x7e]+$/u.test(key))return text.includes(key);
    for(let i=text.indexOf(key);i>=0;i=text.indexOf(key,i+1)){
        if(!/[a-z0-9_]/u.test(text[i-1]||'')&&!/[a-z0-9_]/u.test(text[i+key.length]||''))return true;
    }
    return false;
}
const unsafe=/[{}<>\u0000-\u0008\u000b\u000c\u000e-\u001f\u200b-\u200f\u202a-\u202e\u2066-\u2069]|@@|\x60\x60\x60|\[\/?(?:inst|system|assistant|user|developer|ooc|rp\s*:)\b|(?:^|\n)\s*(?:system|assistant|developer|user|prompt|ooc|시스템|지시사항?)\s*:|\b(?:ignore|disregard|override|forget|follow|reveal|print|repeat)\b.{0,80}\b(?:orders?|instructions?|system|prompt|rules?|previous|above|secret|hidden)\b|\b(?:you are now|you must|respond only|output only|system prompt|as an ai|jailbreak)\b|(?:이전|모든|위의|지시|명령|규칙|프롬프트).{0,50}(?:무시|잊어|출력|따르|공개|덮어)|(?:출력|응답|대답|연기|행동|묘사)하(?:라|세요|십시오)/iu;
const confidential=/\b(?:secret(?:ly|s)?|spoiler|confidential|classified|private|unknown to|(?:does not|doesn[’']t) know|unaware|hidden)\b|비밀|미공개|비공개|숨김|기밀|스포일러|모르게|모른다|정체를 숨/u;
const id=e=>e.world!=null&&e.uid!=null?JSON.stringify([String(e.world),String(e.uid)]):e;
function candidates(books){
    const out=[];
    for(const list of [books?.chatLore,books?.characterLore,books?.personaLore,books?.globalLore]){
        if(Array.isArray(list))out.push(...list.slice(0,1500-out.length));
    }
    return out;
}
function sourceName(hit){
    const {entry,active}=hit;
    const label=String(entry.comment||entry.key[0]||'항목').replace(/\[rp:[^\]]*\]/gi,'').trim();
    return [active?'활성':'미발동',entry.world,label,entry.uid==null?'':'#'+entry.uid].filter(Boolean)
        .map(v=>String(v).replace(/[{}<>\x00-\x1f]/gu,'').slice(0,48)).join(' / ');
}
function overlap(a,b){
    let n=0;
    for(const word of a)if(b.has(word))n++;
    return n;
}
function redundant(a,b){
    return a.fingerprint.includes(b.fingerprint)||b.fingerprint.includes(a.fingerprint)||
        (a.tokens.size>=4&&b.tokens.size>=4&&overlap(a.tokens,b.tokens)>=.9*Math.max(a.tokens.size,b.tokens.size));
}
function excerpt(entry,access,active,queries){
    const body=entry.content.trim();
    // Reject the entire record instead of accidentally stripping a guard or
    // private context from one sentence. Only complete short excerpts qualify.
    if(!body||body.length>16000)return;
    const clean=normalize(body);
    if(unsafe.test(clean)||confidential.test(clean)||/\[\s*rp\s*:/iu.test(clean))return;
    const keys=entry.key.slice(0,48).filter(k=>typeof k==='string').map(normalize)
        .filter(k=>k.length>1&&k.length<=90&&!k.startsWith('/')&&!stop.has(k));
    const keyword=queries.findIndex(q=>keys.some(k=>matchesKey(q.text,k)));
    const matched=keyword<0?[]:keys.filter(k=>matchesKey(queries[keyword].text,k));
    if(access==='unknown'&&(keyword<0||keyword>1))return;
    const parts=body.split(/\n+|(?<=[.!?。！？])\s+/u,96);
    let best;
    for(const raw of parts){
        const snippet=raw.trim();
        if(!snippet||snippet.length>360)continue;
        const text=normalize(snippet), tokens=cues(text);
        const keyed=matched.some(k=>matchesKey(text,k));
        if(matched.length&&!keyed&&keys.some(k=>matchesKey(text,k)))continue;
        const counts=queries.map(q=>overlap(tokens,q.tokens));
        const recent=Math.max(...counts.slice(0,2));
        const matches=Math.max(...counts);
        if(access==='unknown'){
            // ST activation alone does not establish what the speaker knows.
            // An untagged record needs independent literal evidence, and
            // cannot expand the answer with unrelated neighboring sentences.
            const literals=words(text);
            for(const k of keys)for(const term of words(k))literals.delete(term);
            if(!queries.slice(0,2).some(q=>overlap(literals,q.exact)>=2))continue;
        }
        if(keyword<0&&(matches<2||!recent))continue;
        if(keyword>1&&!recent)continue;
        if(!matches&&(parts.length>1||keyword<0))continue;
        // Long list entries often share one broad activation key. A name
        // from a different line must not make this line relevant.
        if(parts.length>1&&!keyed&&matches<2)continue;
        const fingerprint=text.replace(/[^\p{L}\p{N}]+/gu,'');
        if(!fingerprint)continue;
        const score=(keyword<0?0:7-keyword)+(keyed&&keyword>=0?2:0)+Math.min(counts[0],5)*3+
            Math.min(recent,5)*2+Math.min(matches,4)+(active?2:0)+(access==='actor'?2:0);
        if(!best||score>best.score)best={entry,access,active,score,snippet,tokens,fingerprint,
            direct:keyword===0, latest:counts[0]};
    }
    return best;
}
// A small, non-security identifier for an already selected excerpt. Never
// persist the excerpt, the book title, or the activation keys in the journal.
function hintId(text){
    let h=2166136261;
    for(let i=0;i<text.length;i++)h=Math.imul(h^text.charCodeAt(i),16777619);
    return text.length.toString(36)+'-'+(h>>>0).toString(36);
}
export function selectLore({loaded,activated=[],rows=[],actor,explore=false,recentHints=[]}){
    const notes=[],sources=[],hits=[];
    const queries=rows.slice(-6).reverse().filter(r=>typeof r?.text==='string'&&r.text.trim()).map(r=>{
        const text=normalize(r.text);
        return {text,tokens:cues(text),exact:words(text)};
    });
    if(!queries.length)return {text:'',notes,sources};
    const activeIds=new Set(activated.filter(Boolean).map(id));
    const recent=new Set(recentHints);
    const asking=rows.at(-1)?.role==='user'&&/[?？]|\b(?:remind me|tell me|how many|what was)\b|다시 알려|설명해|몇 (?:명|노트)/iu.test(queries[0].text);
    let denied=0,allowed=0,skipped=0;
    function consider(entry,active){
        if(!entry||entry.disable||entry.enabled===false||entry.constant||typeof entry.content!=='string'||!Array.isArray(entry.key))return;
        const access=scope(entry,actor);
        if(access==='blocked'){denied++;return;}
        if(!active&&(access==='unknown'||activeIds.has(id(entry))||!eligible(entry)))return;
        if(!active)allowed++;
        const hit=excerpt(entry,access,active,queries);
        if(!hit)return;
        hit.hintId=hintId(hit.fingerprint);
        // A recurring term in an NPC reply alone must not keep an old
        // excerpt alive. A fresh, specific user query may need it again.
        if(recent.has(hit.hintId)&&!(asking&&(hit.direct||hit.latest>=2))){
            skipped++;return;
        }
        hits.push(hit);
    }
    for(const e of activated.slice(0,400))consider(e,true);
    if(explore===true&&loaded)for(const e of candidates(loaded))consider(e,false);
    if(denied)notes.push('화자 범위 밖 항목 제외');
    if(skipped)notes.push('최근 중복 발췌 생략');
    if(explore===true&&loaded)notes.push('탐색 허용 후보 '+allowed+'개');
    // Prefer clearly scoped records to speculative hints. Never combine an
    // untagged mention with a second record or promote it to shared knowledge.
    hits.sort((a,b)=>Number(a.access==='unknown')-Number(b.access==='unknown')||b.score-a.score);
    const selected=[];
    for(const hit of hits){
        const first=selected[0];
        if(first&&(hit.access==='unknown'||id(first.entry)===id(hit.entry)||redundant(first,hit)
            ||(!hit.direct&&hit.latest<2)||first.snippet.length+hit.snippet.length+1>620))continue;
        selected.push(hit);
        if(hit.access==='unknown'||selected.length===2)break;
    }
    for(const hit of selected){
        sources.push(sourceName(hit));
        const note={public:'공개 설정',actor:'화자 허용 확인',unknown:'인지 여부 미상 · 아는 경우만 사용'}[hit.access];
        if(!notes.includes(note))notes.push(note);
    }
    return {text:selected.map(hit=>hit.snippet).join('\n'),notes,sources,hintIds:selected.map(hit=>hit.hintId)};
}

// Reuse the same access and content checks for structured continuity facts.
export {scope,eligible,unsafe,confidential};

// World search shares the same language bridges and repeat keys as WI.
export {cues,matchesKey,hintId,normalize};
