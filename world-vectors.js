// SillyTavern 1.19.1 /api/vector uses per-user, per-model collections.
// Only explicit sync writes snippets; a turn sends just a search string.
// See src/endpoints/vectors.js and src/vectors/embedding.js in SillyTavern.
export const VECTOR_ID='rpd-world-v1-';
const writing=new Set();
const validHash=Number.isSafeInteger;

function collection(id){
    if(typeof id!=='string'||!/^[A-Za-z0-9_-]{1,96}$/.test(id))throw Error('세계관 식별자를 확인해줘.');
    return VECTOR_ID+id;
}

// ST expects numeric metadata hashes. These identify changes only, not access.
// Query hits must also match the exact currently allowed text.
function fingerprint(id,text){
    let a=2166136261,b=5381;
    const input=id.length+':'+id+text;
    for(let i=0;i<input.length;i++){
        const n=input.charCodeAt(i);
        a=Math.imul(a^n,16777619);
        b=Math.imul(b,33)^n;
    }
    return (b&0x1fffff)*4294967296+(a>>>0);
}
function entries(items){
    if(!Array.isArray(items)||items.length>5000)throw Error('한 세계관에서 최대 5,000개까지 검색할 수 있어.');
    const rows=new Map(),seen=new Set();
    for(const item of items){
        const {id,text}=item||{};
        if(typeof id!=='string'||!id.trim()||id.length>512||typeof text!=='string'||!text.trim()||text.length>4096)
            throw Error('의미 검색 항목의 이름과 본문 길이를 확인해줘.');
        const hash=fingerprint(id,text);
        if(seen.has(id)||rows.has(hash))throw Error('의미 검색 항목이 중복돼 준비를 중단했어.');
        seen.add(id);
        rows.set(hash,{id,text,hash,index:rows.size});
    }
    return rows;
}
function check(signal){
    if(signal?.aborted)throw new DOMException('취소','AbortError');
}
async function request(c,collectionId,action,data,signal){
    check(signal);
    const task=new AbortController();
    const stop=()=>task.abort();
    const timer=setTimeout(stop,action==='query'?3500:action==='insert'?120000:15000);
    signal?.addEventListener('abort',stop,{once:true});
    try{
        const response=await fetch('/api/vector/'+action,{
            method:'POST',mode:'same-origin',credentials:'same-origin',redirect:'error',
            headers:c.getRequestHeaders(),signal:task.signal,
            body:JSON.stringify({source:'transformers',collectionId,...data}),
        });
        if(!response.ok)throw Error();
        const result=action==='query'||action==='list'?await response.json():null;
        check(task.signal);
        return result;
    }catch{
        check(signal);
        throw Error(task.signal.aborted?'의미 검색 응답 시간 초과':'실리태번의 로컬 임베딩 연결과 모델을 확인해줘.');
    }finally{
        clearTimeout(timer);
        signal?.removeEventListener('abort',stop);
    }
}

// Never touch another extension's settings or global vector store. Keep the
// last index until the changed items are prepared; each successful batch is
// discoverable by /list on retry, including after closing the tab.
export async function syncVectors(c,worldId,items,{signal,onProgress}={}){
    const key=collection(worldId),rows=entries(items);
    if(writing.has(key))throw Error('이 세계관의 의미 검색을 이미 준비하고 있어.');
    writing.add(key);
    try{
        const saved=await request(c,key,'list',{},signal);
        if(!Array.isArray(saved)||!saved.every(validHash))throw Error('의미 검색 목록을 읽지 못했어.');
        const prior=new Set(saved);
        const missing=[...rows.values()].filter(row=>!prior.has(row.hash));
        const total=rows.size;
        let done=total-missing.length;
        onProgress?.({done,total});
        for(let i=0;i<missing.length;i+=4){
            const batch=missing.slice(i,i+4).map(({hash,text,index})=>({hash,text,index}));
            await request(c,key,'insert',{items:batch},signal);
            done+=batch.length;
            onProgress?.({done,total});
        }
        check(signal);
        const stale=[...prior].filter(hash=>!rows.has(hash));
        if(stale.length)await request(c,key,'delete',{hashes:stale},signal);
        return {done,total};
    }finally{writing.delete(key);}
}

export async function queryVectors(c,worldId,items,query,{signal}={}){
    check(signal);
    const key=collection(worldId),rows=entries(items);
    if(typeof query!=='string'||query.length>4096)throw Error('의미 검색 문장을 확인해줘.');
    if(!query.trim()||!rows.size||writing.has(key))return [];
    const topK=12;
    const result=await request(c,key,'query',{searchText:query,topK,threshold:0.45},signal);
    // ST returns unfiltered hashes but only threshold-passing metadata.
    if(!Array.isArray(result?.metadata)||result.metadata.length>topK)throw Error('의미 검색 결과 형식을 확인해줘.');
    const ids=new Set();
    for(const hit of result.metadata){
        const row=rows.get(hit?.hash);
        if(row&&hit.text===row.text)ids.add(row.id);
    }
    return [...ids];
}
