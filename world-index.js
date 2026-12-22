// The ST book is authoritative. Keep the derived lookup in memory only.
// Tags from the optional classifier may help retrieval, never form a fact.
import {scope,eligible,unsafe,confidential,normalize,cues,matchesKey,hintId} from './lore.js';
import {loadBook} from './world-books.js';
import {binding,currentWorld} from './world-catalog.js';
import {queryVectors} from './world-vectors.js';
import {readTags} from './world-ai.js';

const rules=[
    ['정보',/rumou?r|hearsay|belie[fv]|소문|의혹|오해|목격|증언/iu],
    ['역사',/history|founded|century|dynasty|역사|시대|창립|건국|연대/iu],
    ['세력',/guild|faction|organization|alliance|army|길드|세력|연맹|조직|군대/iu],
    ['인물',/character|family|parent|mother|father|occupation|인물|가족|부모|어머니|아버지|직업/iu],
    ['사회',/society|custom|tradition|etiquette|법률|관습|계급|사회|문화/iu],
    ['지리',/geography|port|coast|district|capital|island|지리|항구|해안|위치|도시|수도/iu],
    ['법칙',/magic|ability|mechanism|species|마법|능력|종족|법칙/iu],
    ['서사',/event|quest|clue|plot|사건|단서|복선|과제/iu],
];
export const categories=[...rules.map(([kind])=>kind),'기타'];
const cache=new WeakMap();
const safe=s=>!unsafe.test(normalize(s))&&!confidential.test(normalize(s))&&!/\[\s*rp\s*:|unbeknownst|not (?:known|aware)|인지 불가|알지 못|모르고/iu.test(normalize(s));
const plain=s=>typeof s==='string'&&s.trim()&&safe(s);
const owns=(row,actor)=>row.entry?scope(row.entry,actor)==='actor':!!actor&&normalize(row.actor)===normalize(actor);
const ref=(name,uid)=>JSON.stringify([name,String(uid)]);
const tagActor=comment=>/\[rp:actor=([^|\]]+)/iu.exec(normalize(comment))?.[1]||'';
async function digest(input){
    if(!globalThis.crypto?.subtle)return '';
    const bytes=await crypto.subtle.digest('SHA-256',new TextEncoder().encode(input));
    return Array.from(new Uint8Array(bytes),n=>n.toString(16).padStart(2,'0')).join('');
}
function label(text){
    return rules.find(([,re])=>re.test(text))?.[0]||'기타';
}
function permission(entry,bookPublic){
    const comment=entry.comment??'';
    if(typeof comment!=='string'||entry.disable||entry.enabled===false||!Array.isArray(entry.key)||
        !eligible(entry)||!entry.content.trim()||entry.content.length>16000||!safe(entry.content))return 'private';
    const access=scope(entry,tagActor(comment));
    if(access==='unknown'&&bookPublic)return 'public';
    return access==='blocked'?'private':access;
}
async function derive(entry,bookPublic){
    const {world:book,uid,content}=entry;
    const id=ref(book,uid),access=permission(entry,bookPublic);
    const title=String(entry.comment||entry.key?.[0]||'항목').replace(/\[rp:[^\]]*\]/giu,'').trim().slice(0,80)||'항목';
    const text=content.trim();
    const key=JSON.stringify([id,entry.comment,entry.key,content]);
    const keys=Array.isArray(entry.key)?entry.key.slice(0,48).filter(k=>typeof k==='string'&&k.length<=90&&k.length>1).map(normalize):[];
    return {id,book,uid:String(uid),title,access,text,keys,kind:label(title+' '+text.slice(0,500)),
        digest:access==='private'?'':await digest(key),entry};
}
function manual(rule,bySource){
    const source=rule.source,origin=source&&bySource.get(ref(source.book,source.uid));
    const stale=!!source&&(!origin||origin.digest!==source.digest||!['unknown','public'].includes(origin.access));
    const access=stale||!plain(rule.text)||!safe(rule.when)?'private':rule.scope;
    return {...rule,id:'rule-'+rule.id,manual:true,stale,access,keys:rule.when.split(/[,，]/u).map(normalize).filter(Boolean)};
}
export async function scanWorld(c,world,{signal,load=loadBook,tags=readTags,onProgress}={}){
    const old=cache.get(c.extensionSettings),last=old?.id===world.id?old.entries:new Map();
    const entries=new Map(),books=[],missing=[];
    const labels=tags(world.id).catch(()=>new Map());
    let changed=0,skipped=0;
    for(const name of world.books){
        signal?.throwIfAborted();
        let rows;
        try{rows=await load(c,name);}catch{missing.push(name);continue;}
        const allow=world.publicBooks.includes(name);
        for(let i=0;i<rows.length;i+=40){
            signal?.throwIfAborted();
            const batch=rows.slice(i,i+40);
            if(entries.size>=5000){skipped+=rows.length-i;break;}
            if(batch.length>5000-entries.size)skipped+=batch.splice(5000-entries.size).length;
            const result=await Promise.all(batch.map(async entry=>{
                const id=ref(name,entry.uid),prior=last.get(id);
                const key=JSON.stringify([allow,entry]);
                if(prior?.key===key)return prior;
                changed++;
                return {key,row:await derive(entry,allow)};
            }));
            for(const item of result)entries.set(item.row.id,item);
            if(changed&&i%200===160)await new Promise(r=>setTimeout(r,0));
        }
        books.push(name);
        onProgress?.({done:books.length+missing.length,total:world.books.length});
    }
    const ai=await labels;
    signal?.throwIfAborted();
    if(c.extensionSettings)cache.set(c.extensionSettings,{id:world.id,entries});
    const bySource=new Map(),rows=[];
    for(const {row} of entries.values()){
        const meta=row.access==='public'&&row.digest&&ai.get(row.digest);
        const next=meta?{...row,kind:meta.kind,tags:meta.tags,proof:row.text.slice(meta.start,meta.start+meta.length)}:row;
        bySource.set(row.id,next);rows.push(next);
    }
    const custom=world.rules.map(rule=>manual(rule,bySource));
    return {world,books,missing,rows,custom,changed,skipped,
        removed:[...last.keys()].filter(id=>!entries.has(id)).length};
}
export function aiItems(index){
    return index.rows.filter(r=>r.access==='public'&&r.digest)
        .map(({digest,text})=>({digest,text:text.slice(0,1800)}));
}
export function vectorItems(index){
    return index.rows.filter(r=>r.access==='public'&&r.id.length<=512)
        .map(({id,text})=>({id,text:text.slice(0,1800)}));
}

const ask=/[?？]|다시 알려|설명해|\b(?:remind me|tell me)\b/iu;
const fingerprint=s=>hintId(normalize(s).replace(/[^\p{L}\p{N}]+/gu,''));
const overlap=(a,b)=>{let n=0;for(const word of a)if(b.has(word))n++;return n;};
function match(row,query,semantic,queryTerms){
    if(row.manual){
        if(row.when&&!row.keys.some(k=>matchesKey(query,k)))return null;
        return {text:row.text,score:row.when?48:40};
    }
    const key=row.keys.some(k=>matchesKey(query,k));
    const alias=row.tags?.some(t=>matchesKey(query,normalize(t)));
    const multi=row.text.length>360;
    if(multi&&/(?:^|[.!?。！？\n])\s*(?:(?:but|unless|except|however)\b|다만|예외|단[, ])/iu.test(row.text))return null;
    let best;
    const parts=multi?row.text.split(/\n+|(?<=[.!?。！？])\s+/u,96):[row.text];
    for(const s of parts){
        const text=s.trim();
        if(!text||text.length>360)continue;
        const common=overlap(cues(normalize(text)),queryTerms);
        // Never use a vague match on an entire long record to choose a
        // random sentence. Preserve unique multi-sentence conditions intact.
        if(multi&&common<2)continue;
        if(!key&&!alias&&!semantic&&common<2)continue;
        const score=(key?10:0)+(alias?7:0)+(semantic?5:0)+Math.min(5,common)*3;
        if(!best||score>best.score)best={score,text};
    }
    return best;
}
export function rankWorld(index,{actor,rows,mode,recentHints=[],semanticIds=[]}){
    const query=normalize(rows.slice(-2).map(r=>r.text).join('\n'));
    if(!query)return [];
    const latest=rows.at(-1),asking=latest.role==='user'&&ask.test(latest.text);
    const out=[],seen=new Set(),semantic=new Set(semanticIds.slice(0,4));
    const terms=cues(query);
    const pool=mode==='detail'?[...index.custom,...index.rows]:index.rows;
    for(const row of pool){
        if(row.access!=='public'&&!(row.access==='actor'&&owns(row,actor)))continue;
        const hit=match(row,query,semantic.has(row.id),terms);
        if(!hit)continue;
        const key=fingerprint(hit.text);
        if(seen.has(key)||(!row.manual&&!asking&&recentHints.includes(key)))continue;
        seen.add(key);
        out.push({...hit,key,access:row.access,manual:!!row.manual,
            source:row.manual?'직접 설정 · '+row.title:row.book+' / #'+row.uid+' · '+row.title});
    }
    return out.sort((a,b)=>b.score-a.score).slice(0,12);
}
export function chooseWorld(world,ratings,existing=''){
    const rating=new Map(world?.judge?.map((r,i)=>[r.key,ratings?.[i]])||[]);
    const selected=[];
    let left=640;
    for(const r of world?.hits||[]){
        if(existing&&normalize(existing).includes(normalize(r.text)))continue;
        if(ratings?.some(Number.isFinite)&&r.access==='public'&&!r.manual&&!rating.has(r.key))continue;
        const score=rating.get(r.key);
        if(Number.isFinite(score)&&score<.55)continue;
        if(r.text.length>left)continue;
        selected.push(r);
        left-=r.text.length+1;
        if(selected.length===2)break;
    }
    return selected;
}
async function search(c,link,world,input,signal){
    const index=await scanWorld(c,world,{signal});
    let semanticIds=[],fallback=false;
    if(link.semantic){
        try{
            const query=input.rows.slice(-2).map(r=>r.text).join('\n').slice(-1800);
            semanticIds=await queryVectors(c,world.id,vectorItems(index),query,{signal});
        }catch{fallback=true;}
    }
    signal.throwIfAborted();
    const hits=rankWorld(index,{...input,mode:link.mode,semanticIds});
    const judge=link.judge?hits.filter(r=>r.access==='public'&&!r.manual).slice(0,4):[];
    const notes=[];
    if(index.missing.length)notes.push('연결 누락 '+index.missing.length+'권');
    if(index.skipped)notes.push('색인 한도 초과');
    if(link.mode==='detail'&&index.custom.some(r=>r.stale))notes.push('원문 변경 · 연결 설정 보류');
    if(link.semantic)notes.push(fallback?'의미 검색 실패 · 단어 검색':semanticIds.length?'의미 검색 일치':'의미 검색 일치 없음');
    // Read-only checks can include untagged entries. They are never
    // part of a model request or saved result. Prioritize matching hits.
    const eligibleRows=index.rows.filter(r=>r.access==='public'||r.access==='unknown'||
        (r.access==='actor'&&owns(r,input.actor)));
    let local;
    if(eligibleRows.length>400){
        const query=normalize(input.rows.slice(-2).map(r=>r.text).join('\n'));
        const relevant=[],other=[];
        for(const r of eligibleRows){
            (r.keys.some(key=>matchesKey(query,key))?relevant:other).push(r.entry);
            if(relevant.length>=400)break;
        }
        local=relevant.concat(other).slice(0,400);
        notes.push('세계 설정 대조 · 관련 항목 우선 최대 400건');
    }else local=eligibleRows.map(r=>r.entry);
    return {hits,judge,notes,count:index.rows.length,mode:link.mode,local};
}
// A missing book, slow ST server or blocked IndexedDB must not stall RP.
export async function sceneWorld(c,input,signal){
    const link=binding(c);
    if(link.mode==='basic')return;
    const world=currentWorld(c);
    if(!world)return {hits:[],judge:[],notes:['선택한 세계관 없음']};
    const job=new AbortController();
    const cancel=()=>job.abort();
    signal.addEventListener('abort',cancel,{once:true});
    const timer=setTimeout(cancel,link.semantic?4700:1800);
    try{
        if(signal.aborted)return;
        const cancelled=new Promise((_,reject)=>job.signal.addEventListener('abort',()=>reject(Error()),{once:true}));
        return await Promise.race([search(c,link,world,input,job.signal),cancelled]);
    }catch{return {hits:[],judge:[],notes:['세계관 검색 지연 또는 실패 · 기존 판독 유지']};}
    finally{clearTimeout(timer);signal.removeEventListener('abort',cancel);}
}
