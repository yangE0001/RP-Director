import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {mountStudio} from '../studio.js';

function fixture(t,{legacy=false,late=false}={}){
    const row={id:legacy?'custom':'nonQRFormItems'},left={parentElement:row,append:place('append')};
    const menu={id:'options_button',parentElement:left},wand={parentElement:left,after:place('after')};
    const input={parentElement:row,before:place('before')};
    let launcher,ready=!late,enabled=false;
    const placements=[];
    function place(kind){
        return button=>{launcher=button;button.isConnected=true;placements.push(kind);};
    }
    const element=()=>({attachShadow:element,addEventListener(){},append(){},setAttribute(){},
        classList:{toggle(k,v){this[k]=v;}},querySelector:element});
    const original=globalThis.document;
    t.after(()=>{if(original)globalThis.document=original;else delete globalThis.document;});
    globalThis.document={
        createElement:element,body:element(),
        querySelector:k=>ready&&k==='#leftSendForm'?left:null,
        getElementById:id=>({send_textarea:input,options_button:menu,extensionsMenuButton:wand,
            'yuni-rpd-mini':launcher?.isConnected?launcher:null})[id]
    };
    const studio=mountStudio({ctx:()=>({}),options:()=>({enabled}),latest:()=>null});
    return {refresh:()=>{ready=true;enabled=true;studio.refresh();},placements,button:()=>launcher};
}

test('mini button goes directly before the input in the ST flex row without moving the wand',t=>{
    const f=fixture(t),button=f.button();
    assert.equal(button.type,'button');assert.equal(button.id,'yuni-rpd-mini');
    assert.equal(typeof button.onclick,'function');
    f.refresh();f.refresh();
    assert.equal(button.classList['rpd-live'],true);
    assert.deepEqual(f.placements,['before']);
    const css=readFileSync(new URL('../style.css',import.meta.url),'utf8');
    assert.match(css,/#nonQRFormItems\s*>\s*#yuni-rpd-mini\s*\{\s*order:\s*2\b/);
    assert.match(css,/#leftSendForm\s*>\s*#yuni-rpd-mini\s*\{\s*order:\s*5\b/);
});

test('late or replaced input toolbar gets one working shortcut after the wand in custom layouts',t=>{
    const f=fixture(t,{legacy:true,late:true});
    assert.equal(f.button(),undefined);
    f.refresh();f.refresh();
    assert.deepEqual(f.placements,['after']);
    f.button().isConnected=false;
    f.refresh();f.refresh();
    assert.deepEqual(f.placements,['after','after']);
    assert.equal(typeof f.button().onclick,'function');
});
