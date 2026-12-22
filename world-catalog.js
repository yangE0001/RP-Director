// Shared definitions stay in this ST account. A room holds only a selection.
// Do not put chat events, embeddings, API keys or book bodies in the catalog.
export const CATALOG='yuni_rp_director_worlds_v1';
export const BINDING='yuni_rp_director_world_link_v1';
export const WORLD_LIMITS=Object.freeze({worlds:40,books:80,rules:200,book:255,name:80,
    title:80,text:360,when:120,actor:80,kind:32,bytes:512*1024});
const object=x=>x!==null&&typeof x==='object'&&!Array.isArray(x);
const basic=()=>({mode:'basic',id:'',semantic:false,judge:false});
const pending=new WeakMap();
const previous=(owner,key)=>pending.has(owner)?pending.get(owner).old:owner[key];
const invalid=message=>{throw Error(message);};

function field(value,limit,label,optional=false,exact=false){
    if(optional&&value===undefined)return '';
    if(typeof value!=='string'||value.length>limit||(!optional&&!value.trim())||
        /[\x00-\x08\x0b\x0c\x0e-\x1f\x7f]/u.test(value)){
        invalid(label+' 형식을 확인해줘. 최대 '+limit+'자야.');
    }
    // Filenames and source IDs must match the provider exactly.
    return exact?value:value.trim();
}
function identifier(value,create){
    if(create&&(value===undefined||value==='')){
        const bytes=globalThis.crypto.getRandomValues(new Uint8Array(16));
        return Array.from(bytes,b=>b.toString(16).padStart(2,'0')).join('');
    }
    if(typeof value!=='string'||!/^[a-z0-9-]{1,64}$/.test(value))invalid('세계관 또는 설정 ID를 확인해줘.');
    return value;
}
function list(values,max,transform,key=v=>v){
    if(!Array.isArray(values)||values.length>max)invalid('목록의 형식이나 개수를 확인해줘. 최대 '+max+'개야.');
    const items=Array.from(values,transform);
    if(new Set(items.map(key)).size!==items.length)invalid('중복된 항목이 있어.');
    return items;
}
const bookName=name=>field(name,WORLD_LIMITS.book,'로어북 이름',false,true);
function rule(data,create){
    if(!object(data)||!['actor','private','public'].includes(data.scope))invalid('설정의 공개 범위를 확인해줘.');
    const {title,text,when,actor,kind}=WORLD_LIMITS;
    const item={id:identifier(data.id,create),title:field(data.title,title,'설정 제목'),
        text:field(data.text,text,'설정 본문'),when:field(data.when,when,'적용 조건',true),
        actor:field(data.actor,actor,'화자',true),scope:data.scope,kind:field(data.kind,kind,'분류',true)||'setting'};
    if((item.scope==='actor'&&!item.actor)||(item.scope==='public'&&item.actor))invalid('공개 범위와 화자 이름을 확인해줘.');
    if(data.source!==undefined){
        const source=data.source;
        if(!object(source)||typeof source.digest!=='string'||!/^[0-9a-f]{64}$/.test(source.digest)){
            invalid('설정의 원문 근거가 올바르지 않아.');
        }
        item.source={book:bookName(source.book),uid:field(source.uid,128,'원문 ID',false,true),digest:source.digest};
    }
    return item;
}
function world(data,create=false){
    if(!object(data)||!Number.isSafeInteger(data.revision)||data.revision<1)invalid('세계관 버전이 올바르지 않아.');
    const {name,books,rules}=WORLD_LIMITS;
    const value={id:identifier(data.id,create),name:field(data.name,name,'세계관 이름'),revision:data.revision,
        books:list(data.books,books,bookName),
        publicBooks:list(data.publicBooks===undefined?[]:data.publicBooks,books,bookName),
        rules:list(data.rules,rules,v=>rule(v,create),r=>r.id)};
    if(value.publicBooks.some(name=>!value.books.includes(name)))invalid('공개로 허용한 로어북을 먼저 연결해줘.');
    return value;
}
function readCatalog(root){
    if(!object(root)||!Object.hasOwn(root,CATALOG)&&!pending.has(root))return [];
    const data=previous(root,CATALOG);
    if(!data&&pending.has(root)&&!pending.get(root).existed)return [];
    if(!object(data)||data.version!==1)invalid('세계관 목록 형식을 확인해줘. 원본을 유지했어.');
    return list(data.worlds,WORLD_LIMITS.worlds,x=>world(x),x=>x.id);
}
function selection(value){
    if(!object(value)||!['auto','detail','basic'].includes(value.mode)||typeof value.semantic!=='boolean'||
        (value.judge!==undefined&&typeof value.judge!=='boolean')){
        invalid('세계관 연결 설정을 확인해줘.');
    }
    if(value.mode==='basic')return basic();
    return {mode:value.mode,id:identifier(value.id,false),semantic:value.semantic,judge:value.judge===true};
}
function readBinding(root){
    if(!object(root)||!Object.hasOwn(root,BINDING)&&!pending.has(root))return basic();
    const value=previous(root,BINDING);
    if(!value&&pending.has(root)&&!pending.get(root).existed)return basic();
    if(!object(value)||value.version!==1)invalid('이 채팅의 세계관 연결 형식을 확인해줘.');
    return selection(value);
}
// Reads return detached copies. Broken or newer formats cannot enable a
// selection, and a subsequent write must pass the strict readers above.
export function catalog(c){
    try{return readCatalog(c.extensionSettings);}catch{return [];}
}
export function binding(c){
    try{return readBinding(c.chatMetadata);}catch{return basic();}
}
export function currentWorld(c){
    const link=binding(c);
    return link.mode==='basic'?null:catalog(c).find(w=>w.id===link.id)??null;
}

// ST may debounce or internally handle errors. Only explicit failures can be
// rolled back. A room switch must never apply the rollback to another owner.
async function persist(owner,key,next,save){
    if(pending.has(owner))invalid('저장 중이야. 잠시 후 다시 시도해줘.');
    const existed=Object.hasOwn(owner,key),old=owner[key];
    pending.set(owner,{existed,old});
    try{
        owner[key]=next;
        const status=await save();
        if(status===false||status?.ok===false||owner[key]!==next)throw Error();
    }catch{
        if(owner[key]===next){
            if(existed)owner[key]=old;
            else delete owner[key];
        }
        invalid('세계관 저장 요청 실패. 설정을 확인해줘.');
    }finally{pending.delete(owner);}
}
export async function saveWorld(c,data){
    const root=c.extensionSettings;
    if(!object(root)||typeof c.saveSettingsDebounced!=='function')invalid('실리태번 계정 설정을 확인해줘.');
    if(!object(data))invalid('세계관 정보를 확인해줘.');
    const worlds=readCatalog(root);
    const fresh=data.id===undefined||data.id==='';
    const index=fresh?-1:worlds.findIndex(w=>w.id===data.id);
    const old=worlds[index];
    if(!fresh&&(!old||old.revision!==data.revision))invalid('세계관이 변경됐어. 목록을 다시 열어줘.');
    if(fresh&&worlds.length>=WORLD_LIMITS.worlds)invalid('세계관은 최대 '+WORLD_LIMITS.worlds+'개까지 등록할 수 있어.');
    const updated=world({...(fresh?{books:[],rules:[]}:old),...data,revision:(old?.revision||0)+1},true);
    if(fresh)worlds.push(updated);
    else worlds[index]=updated;
    const next={version:1,worlds};
    if(new TextEncoder().encode(JSON.stringify(next)).length>WORLD_LIMITS.bytes)invalid('세계관 목록이 512 KiB를 넘었어. 설정을 줄여줘.');
    await persist(root,CATALOG,next,()=>c.saveSettingsDebounced());
    return world(updated);
}
export async function bindWorld(c,data){
    const root=c.chatMetadata;
    if(!object(root)||!c.getCurrentChatId?.()||typeof c.saveMetadata!=='function')invalid('저장할 채팅을 먼저 열어줘.');
    readBinding(root);
    const link=selection({semantic:false,...data});
    if(link.mode!=='basic'&&!readCatalog(c.extensionSettings).some(w=>w.id===link.id)){
        invalid('연결할 세계관이 없어. 목록을 다시 열어줘.');
    }
    await persist(root,BINDING,{version:1,...link},()=>c.saveMetadata());
    return link;
}
