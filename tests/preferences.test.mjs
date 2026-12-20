import {test} from 'node:test';
import assert from 'node:assert/strict';
import {savePreset,preferences,forNewChat,actorKey,PREFS,renamePreset,costLabel,enablingWriter} from '../preferences.js';
import {studioSettings,usesWriter} from '../studio-settings.js';
import {ID} from '../runtime.js';
const fixture=()=>({extensionSettings:{other:{untouched:1}},characters:[{avatar:'p0.png'},{avatar:'p1.png'}],
    characterId:0,getCurrentChatId:()=>'A',chatMetadata:{},saves:0,saveSettingsDebounced(){this.saves++;}});
test('new chats snapshot auto opt-in independently; character, shared, group and local priorities',()=>{
    const c=fixture();
    savePreset(c,'global',{mode:'jev',enabled:true,apiKey:'omit-me',journal:'omit-me',genre:'일상'});
    assert.equal(forNewChat(c,ID).enabled,false);
    savePreset(c,'character',{mode:'server',combine:true,writer:true,genre:'추리'},true);
    const copy=forNewChat(c,ID);
    assert.equal(copy.genre,'추리');assert(copy.enabled&&usesWriter(copy));
    assert.equal(c.saves,2);assert.deepEqual(c.extensionSettings.other,{untouched:1});
    assert.doesNotMatch(JSON.stringify(c.extensionSettings),/omit-me/);
    c.chatMetadata[ID]=copy;
    assert.equal(forNewChat(c,ID),null);
    copy.enabled=false;
    assert(preferences(c).selected.enabled);
    c.groupId='group';assert(!actorKey(c));
    assert.equal(preferences(c).selected.genre,'일상');
    assert.throws(()=>savePreset(c,'character',{},true));
    c.groupId=null;c.characterId=1;
    assert.equal(preferences(c).selected.genre,'일상');
    c.characters[0].avatar='new.png';renamePreset(c,'p0.png','new.png');
    c.characterId=0;assert.equal(preferences(c).scope,'캐릭터');
    assert(!Object.hasOwn(c.extensionSettings[PREFS].characters,'avatar:p0.png'));
    savePreset(c,'character',null);
    assert.equal(preferences(c).scope,'공통');
    savePreset(c,'global',null);assert.equal(preferences(c).selected,null);
    assert.equal(c.chatMetadata[ID].genre,'추리');
});
test('no implicit paid mode from damaged settings, no cross-account or connection leak on failure',()=>{
    const c=fixture();c.saveSettingsDebounced=()=>{throw Error('failure');};
    assert.throws(()=>savePreset(c,'global',{mode:'server'},true));
    assert(!Object.hasOwn(c.extensionSettings,PREFS));
    c.extensionSettings[PREFS]={version:1,global:{version:1,controls:{mode:'server',enabled:true}},characters:{}};
    assert.equal(forNewChat(c,ID),null);
    c.extensionSettings[PREFS].version=2;
    assert.throws(()=>savePreset(c,'global',{mode:'server'},true));
    assert.equal(c.extensionSettings[PREFS].version,2);
    c.characters[0].avatar='none';assert(!actorKey(c));
});
test('quick writer activation keeps preselected Jev relay and requires one existing AI call at most',()=>{
    for(const mode of ['base','helper','jev','server']){
        const orig=studioSettings({mode});
        const next={...orig,...enablingWriter(orig)};
        assert(usesWriter(next)&&next.enabled);
        assert.equal(next.mode,mode==='base'?'helper':mode);
        assert.match(costLabel(next),/기존 AI 최대 1회/);
        assert.equal(orig.writer,false);
    }
});
