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
    const comment=String(entry.comment??'');
    const tags=[...comment.matchAll(/\[rp:([^\]]+)\]/gi)];
    if(!tags.length)return /\[rp:/i.test(comment)?'blocked':'unknown';
    if(tags.length!==1||(comment.match(/\[rp:/gi)||[]).length!==1)return 'blocked';
    const tag=normalize(tags[0][1]);
    if(tag==='public')return 'public';
    if(tag.startsWith('actor=')&&normalize(actor)&&tag.slice(6).split('|').map(normalize).includes(normalize(actor)))return 'actor';
    return 'blocked';
}
function eligible(entry){
    // Do not second-guess ST's trigger rules for nonstandard entries.
    return entry.key?.length && !entry.constant && !entry.vectorized && !entry.group &&
        !entry.sticky && !entry.cooldown && !entry.delay && !entry.delayUntilRecursion &&
        !entry.excludeRecursion && !entry.preventRecursion &&
        !entry.triggers?.length && !entry.characterFilter?.names?.length && !entry.characterFilter?.tags?.length &&
        !entry.keysecondary?.length && !entry.decorators?.length && !entry.outletName &&
        (entry.position==null || [0,1].includes(entry.position)) &&
        (entry.probability==null || Number(entry.probability)===100) &&
        !entry.key.some(k=>typeof k!=='string'||k.startsWith('/')||/[{}]/u.test(k));
}
const id=e=>e.world!=null&&e.uid!=null?JSON.stringify([e.world,e.uid]):e;
function candidates(books){
    const out=[];
    for(const list of [books?.chatLore,books?.characterLore,books?.personaLore,books?.globalLore]){
        if(Array.isArray(list))out.push(...list.slice(0,1500-out.length));
    }
    return out;
}
export function selectLore({loaded,activated=[],rows=[],actor,explore=false}){
    const notes=[], sources=[],activeIds=new Set(activated.filter(Boolean).map(id));
    const queries=rows.slice(-6).reverse().map(r=>({text:normalize(r.text),tokens:words(r.text)}));
    let best, denied=0,allowed=0;
    function consider(entry,active){
        if(!entry||entry.disable||entry.constant||typeof entry.content!=='string'||!Array.isArray(entry.key))return;
        const access=scope(entry,actor);
        if(access==='blocked'){denied++;return;}
        if(!active && (access==='unknown'||activeIds.has(id(entry))||!eligible(entry)))return;
        if(!active)allowed++;
        if(/[{}]|@@|<\/?(?:system|assistant|user|script)\b/iu.test(entry.content))return;
        const keys=entry.key.slice(0,48).map(normalize).filter(k=>k.length>1&&k.length<=90&&!k.startsWith('/'));
        const keyword=queries.findIndex(q=>keys.some(k=>q.text.includes(k)));
        if(active&&keyword<0&&access==='unknown')return;
        const body=entry.content.trim().slice(0,3200);
        if(!body)return;
        const parts=body.length<=360?[body]:body.split(/\n+|(?<=[.!?。])\s+/u).slice(0,50);
        for(const part of parts){
            const snippet=part.trim();
            if(!snippet||snippet.length>360)continue;
            const tokens=words(snippet);
            const overlap=queries.map(q=>{
                let n=0;
                for(const token of tokens)if(q.tokens.has(token))n++;
                return n;
            });
            const recent=Math.max(0,...overlap.slice(0,2));
            const matches=Math.max(0,...overlap);
            if(keyword<0 && (matches<2||recent<1))continue;
            if(parts.length>1&&!matches)continue;
            const score=(keyword<0?0:8-keyword)+Math.min(recent,5)*2+Math.min(matches,4)+(active?2:0);
            if(!best||score>best.score)best={entry,active,score,snippet,access};
        }
    }
    for(const e of activated.slice(0,400))consider(e,true);
    if(explore&&loaded)for(const e of candidates(loaded))consider(e,false);
    if(denied)notes.push('화자 범위 밖 항목 제외');
    if(explore&&loaded)notes.push('탐색 허용 후보 '+allowed+'개');
    if(!best)return {text:'',notes,sources};
    const {entry,active,snippet,access}=best;
    const label=String(entry.comment||entry.key[0]||'항목').replace(/\[rp:[^\]]*\]/gi,'').trim().slice(0,48);
    sources.push([active?'활성':'미발동',entry.world,label,entry.uid==null?'':'#'+entry.uid].filter(Boolean).join(' / '));
    notes.push({public:'공개 설정',actor:'화자 허용 확인',unknown:'인지 여부 미상 · 아는 경우만 사용'}[access]);
    return {text:snippet,notes,sources};
}
