// Per-account presets contain only studio controls. Never copy chat metadata,
// credentials, story notes or the state of a previously selected conversation.
import {studioSettings} from './studio-settings.js';
export const PREFS='yuni_rp_director_defaults_v1';
const validObject=x=>x && typeof x==='object'&&!Array.isArray(x);
const own=(obj,k)=>validObject(obj)&&Object.hasOwn(obj,k)?obj[k]:undefined;
export function actorKey(c){
    if(c.groupId!=null||c.characterId==null)return '';
    const avatar=c.characters?.[c.characterId]?.avatar;
    return typeof avatar==='string'&&avatar.trim()&&avatar!=='none'?'avatar:'+avatar:'';
}
function asPreset(x){
    if(!validObject(x)||x.version!==1||!validObject(x.controls))return null;
    // Older presets have no writer timeout. Supply only this non-billing
    // default and still require every original connection and consent field.
    const stored={writerTimeout:'18',...x.controls};
    const controls=studioSettings(stored);
    // Corrupt or incomplete settings never authorize a new paid connection.
    if(Object.keys(controls).some(k=>!Object.hasOwn(stored,k)||controls[k]!==stored[k]))return null;
    return controls;
}
export function preferences(c){
    const all=c.extensionSettings?.[PREFS],key=actorKey(c);
    const global=asPreset(own(all,'global'));
    const character=key?asPreset(own(all?.characters,key)):null;
    return {global,character,key,selected:character||global,
        scope:character?'캐릭터':global?'공통':'',available:!!c.extensionSettings&&typeof c.saveSettingsDebounced==='function'};
}
export function forNewChat(c,id){
    if(!c.chatMetadata||!c.getCurrentChatId?.()||Object.hasOwn(c.chatMetadata,id))return null;
    return preferences(c).selected;
}
function update(c,mutate){
    if(!preferences(c).available)throw Error('실리태번 설정 저장 기능을 확인해줘.');
    const root=c.extensionSettings,old=root[PREFS],existed=Object.hasOwn(root,PREFS);
    if(existed&&(!validObject(old)||old.version!==1||!validObject(old.characters)))throw Error('기본값 형식을 확인해줘. 기존 설정은 유지했어.');
    const out={...old,version:1,characters:{...old?.characters}};
    mutate(out);
    root[PREFS]=out;
    try{ c.saveSettingsDebounced(); }
    catch{
        if(existed)root[PREFS]=old;else delete root[PREFS];
        throw Error('기본값 저장 요청 실패');
    }
}
export function savePreset(c,scope,values,auto=false){
    const key=actorKey(c);
    if(scope!=='global'&&(scope!=='character'||!key))throw Error('개인 채팅에서 캐릭터를 확인해줘.');
    // null explicitly removes the chosen default, not the current chat.
    const entry=values===null?null:{version:1,controls:{...studioSettings(values),enabled:auto===true}};
    update(c,all=>{
        const target=scope==='global'?all:all.characters,k=scope==='global'?'global':key;
        if(entry)target[k]=entry;else delete target[k];
    });
}
export function renamePreset(c,from,to){
    if(!from||!to||typeof from!=='string'||typeof to!=='string'||to==='none'||from===to)return;
    const map=c.extensionSettings?.[PREFS]?.characters,old='avatar:'+from,key='avatar:'+to;
    if(asPreset(own(map,old))&&!Object.hasOwn(map,key))update(c,all=>{
        all.characters[key]=all.characters[old];delete all.characters[old];
    });
}
export const isJev=s=>s.mode==='jev'||s.mode==='server';
export function enablingWriter(s){
    const patch={writer:true,enabled:true};
    if(s.mode==='base')patch.mode='helper';
    if(isJev(s))patch.combine=true;
    return patch;
}
export function costLabel(s){
    const provider=isJev(s),helper=s.mode==='helper'||(provider&&s.combine);
    return [provider&&'Jev 1회',helper&&'기존 AI 최대 1회'].filter(Boolean).join(' + ')||'추가 호출 없음';
}
