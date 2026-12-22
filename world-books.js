// SillyTavern 1.19.1. Reading the WI catalog must never trigger an extra
// generation scan, change WI selections, or open the world editor.
async function worldInfo() {
    try { return await import('../../../world-info.js'); }
    catch { return {}; } // A nonstandard install can still use the context API.
}

const array=value=>Array.isArray(value)?value:[];
function catalog(c,wi) {
    const names=c.getWorldInfoNames?.()??wi.world_names;
    if(!Array.isArray(names))throw Error('실리태번 로어북 목록을 읽을 수 없어.');
    // Book names are file identifiers, not labels. Preserve spaces and case.
    return new Set(names.filter(x=>typeof x==='string'&&x.trim()));
}

export async function listBooks(c,wi) {
    wi??=await worldInfo();
    const names=catalog(c,wi);
    const linked=new Set(array(wi.selected_world_info));
    linked.add(c.chatMetadata?.[wi.METADATA_KEY||'world_info']);
    linked.add(c.powerUserSettings?.persona_description_lorebook);
    const extras=array(wi.world_info?.charLore);
    function addCard(card) {
        if(!card)return;
        linked.add(card.data?.extensions?.world);
        if(typeof card.avatar!=='string')return;
        const key=card.avatar.replace(/\.[^/.]+$/, '');
        for(const name of array(extras.find(row=>row?.name===key)?.extraBooks))linked.add(name);
    }
    if(c.groupId!=null && c.groupId!==''){
        // Group suggestions are the union of enabled participants' books.
        // This is not evidence that ST activated a book or an actor knows it.
        const group=array(c.groups).find(g=>g&&String(g.id)===String(c.groupId));
        const members=new Set(array(group?.members));
        for(const avatar of array(group?.disabled_members))members.delete(avatar);
        for(const card of array(c.characters))if(members.has(card?.avatar))addCard(card);
    }else if(c.characterId!=null)addCard(c.characters?.[c.characterId]);
    return Array.from(names,name=>({name,linked:linked.has(name)}));
}

// /get can return a dummy {entries:{}} after a book is removed. Check the
// server list only for an empty result, not once per ordinary book or entry.
async function confirmEmpty(c,name) {
    if(typeof c.getRequestHeaders!=='function')return false;
    const response=await fetch('/api/worldinfo/list',{
        method:'POST',headers:c.getRequestHeaders(),body:'{}',
        credentials:'same-origin',redirect:'error',cache:'no-store',
    });
    return response.ok&&array(await response.json()).some(row=>row?.file_id===name);
}

export async function loadBook(c,name,wi) {
    if(!c.getWorldInfoNames||!c.loadWorldInfo)wi??=await worldInfo();
    if(!catalog(c,wi).has(name))throw Error('연결한 로어북이 목록에 없어. 이름과 연결을 확인해줘.');
    let entries;
    try{
        const book=c.loadWorldInfo?await c.loadWorldInfo(name):await wi.loadWorldInfo(name);
        entries=book?.entries;
        if(!entries||typeof entries!=='object')throw Error();
        if(!Object.keys(entries).length&&!await confirmEmpty(c,name))throw Error();
    }catch{throw Error('로어북을 읽지 못했어. 파일과 연결을 확인해줘.');}
    const seen=new Set();
    return Object.entries(entries).map(([index,row])=>{
        const uid=row?.uid??index;
        if(!row||Array.isArray(row)||typeof row.content!=='string'||
            !(Number.isSafeInteger(uid)||(typeof uid==='string'&&uid.trim()))||seen.has(String(uid))){
            throw Error('로어북 항목 형식이나 중복 ID를 확인해줘.');
        }
        seen.add(String(uid));
        // Never expose ST's mutable cache or accept a spoofed source name.
        return {...structuredClone(row),world:name,uid};
    });
}
