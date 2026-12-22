import {test} from 'node:test';
import assert from 'node:assert/strict';
import {worldCard,worldStudio} from '../studio-world.js';
import {bindWorld,saveWorld,binding,currentWorld,catalog,CATALOG,BINDING} from '../world-catalog.js';

function context(){
    return {extensionSettings:{},chatMetadata:{other:'preserve'},chat:[],getCurrentChatId:()=> 'room',
        saveSettingsDebounced(){},async saveMetadata(){}};
}
function actions(html){return [...html.matchAll(/data-act="([^"]+)"/g)].map(m=>m[1]);}
function studio(c){
    let markup='',message='',closed=0,modal={open:false};
    const ui=worldStudio({api:{ctx:()=>c,busy:()=>false,options:()=>({}),clearView(){}},
        q:s=>s==='#modal'?modal:null,pop:(_,body)=>{markup=body;modal.open=true;},closeModal:()=>{closed++;modal.open=false;},
        refresh(){},notify:value=>{message=value;}});
    return {ui,markup:()=>markup,message:()=>message,closed:()=>closed};
}
test('the connected world card separates status, daily tools and connection controls without changing actions',async()=>{
    const c=context();
    const w=await saveWorld(c,{name:'<img src=x onerror=alert(1)>',books:Array.from({length:18},(_,i)=>'Book '+i)});
    await bindWorld(c,{mode:'detail',id:w.id,semantic:true,judge:true});
    const before=JSON.stringify(c.extensionSettings);
    const html=worldCard(c,{library:{count:606,candidates:4,used:2}});
    assert.deepEqual(actions(html),['atlas:link','latest','atlas:scan','atlas:edit','atlas:rules','atlas:new','atlas:off']);
    assert.match(html,/wk-status[\s\S]*wk-actions[\s\S]*wk-footer[\s\S]*wk-help/);
    assert.match(html,/18권 · 직접 설정 0건/);
    assert.match(html,/의미 검색/);assert.match(html,/Jev 연동/);
    assert.match(html,/검토 606건/);
    assert.doesNotMatch(html,/<img/);
    assert.equal(JSON.stringify(c.extensionSettings),before);
});
test('an unbound chat can create and choose worlds without exposing another room’s settings',async()=>{
    const c=context();
    assert.deepEqual(actions(worldCard(c)),['atlas:new']);
    await saveWorld(c,{name:'Other world'});
    assert.deepEqual(actions(worldCard(c)),['atlas:link','atlas:new']);
    assert.doesNotMatch(worldCard(c),/Other world/);
    assert.equal(currentWorld(c),null);
});
test('a missing world can be detached even with an empty catalog, leaving unrelated data intact',async()=>{
    const c=context();
    const w=await saveWorld(c,{name:'Lost world'});
    await bindWorld(c,{mode:'auto',id:w.id,judge:true});
    c.extensionSettings[CATALOG]={version:1,worlds:[]};
    assert.deepEqual(actions(worldCard(c)),['atlas:new','atlas:off']);
    assert.match(worldCard(c),/찾지 못했어/);
    const {ui,closed}=studio(c);
    await ui.action('off');
    assert.equal(binding(c).mode,'basic');
    assert.equal(c.chatMetadata.other,'preserve');
    assert.equal(catalog(c).length,0);
    assert.equal(closed(),1);
});
test('a stale settings modal cannot save after the binding changes without a world revision change',async()=>{
    const c=context();
    const w=await saveWorld(c,{name:'Shared'});
    await bindWorld(c,{mode:'auto',id:w.id});
    const {ui,markup}=studio(c);
    await ui.action('link');
    assert.match(markup(),/wk-link/);
    await bindWorld(c,{mode:'detail',id:w.id,judge:true});
    const prior=structuredClone(c.chatMetadata[BINDING]);
    await assert.rejects(ui.action('apply'),/세계관이 변경/);
    assert.deepEqual(c.chatMetadata[BINDING],prior);
});
