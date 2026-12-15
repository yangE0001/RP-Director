// Opt-in, per browser origin. Same-origin scripts can also use this key.
function storage(mode, action, value) {
    return new Promise((resolve,reject)=>{
        const open=indexedDB.open('rp-director-credentials',1);
        open.onupgradeneeded=()=>open.result.createObjectStore('keys');
        open.onerror=open.onblocked=()=>reject(Error('저장소 접근 실패'));
        open.onsuccess=()=>{
            const db=open.result;
            try{
                const tx=db.transaction('keys',action==='get'?'readonly':'readwrite');
                const store=tx.objectStore('keys');
                const request=action==='put'?store.put(value,mode):store[action](mode);
                tx.oncomplete=()=>resolve(request.result);
                tx.onabort=()=>reject(Error('저장 실패'));
            }catch(e){reject(e);}
            finally{db.close();}
        };
    });
}
export function cleanKey(raw){
    const key=raw.trim().replace(/^Bearer\s+/i,'').trim();
    if(key && !/^[!-~]+$/.test(key)) throw Error('키의 공백·문자 확인');
    return key;
}
export async function saveKey(mode,input){
    const key=cleanKey(input);
    if(!key)throw Error('Jev 키가 없어');
    const wrapping=await crypto.subtle.generateKey({name:'AES-GCM',length:256},false,['encrypt','decrypt']);
    const iv=crypto.getRandomValues(new Uint8Array(12));
    const encrypted=await crypto.subtle.encrypt({name:'AES-GCM',iv},wrapping,new TextEncoder().encode(key));
    await storage(mode,'put',{wrapping,iv,encrypted});
}
export async function readKey(mode){
    const record=await storage(mode,'get');
    if(!record)return '';
    const {wrapping,iv,encrypted}=record;
    return new TextDecoder().decode(await crypto.subtle.decrypt({name:'AES-GCM',iv},wrapping,encrypted));
}
export const clearKey=mode=>storage(mode,'delete');
