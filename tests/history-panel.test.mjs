import {test} from 'node:test';
import assert from 'node:assert/strict';
import {logDetail} from '../studio-panels.js';

const guard={status:'clear',scanned:18,active:0,loaded:2,card:0,known:2,
    evidence:3,history:2,used:0,shared:true,delivery:'seen'};

test('multiple sources and local life checks can accompany a generic instruction',()=>{
    const html=logDetail({guard});
    assert.match(html,/로어북 검토 18건 · 근거로 쓴 항목 3건/);
    assert.match(html,/기기에서 대조한 설정 .*미발동 2건/);
    assert.match(html,/생사 명시 2건 · 이 중 사건 서술에서 확인한 생사 2건/);
    assert.match(html,/개별 설정 0건 · 일반 보호 지침만 작성했어/);
    assert.match(html,/조립된 프롬프트에서 보호 지침 확인/);
    assert.match(html,/기존 AI에도 보호 지침을 보냈어/);
});

test('selection is separate from delivery and no event wording is displayed',()=>{
    const html=logDetail({guard:{...guard,used:1,shared:false,delivery:'missing',
        text:'PRIVATE_TEXT',subject:'PRIVATE_NAME',historyReason:'PRIVATE_CAUSE'}});
    assert.match(html,/보호 지침에 넣은 개별 설정 1건/);
    assert.match(html,/보호 지침을 찾지 못했어/);
    assert.doesNotMatch(html,/PRIVATE|일반 보호 지침만|기존 AI에도 보호 지침/);
});

test('old and malformed counts do not imply zero constraints or expose raw strings',()=>{
    for(const fields of [{},{used:-1,evidence:Infinity,history:'PRIVATE'}]){
        const html=logDetail({guard:{status:'clear',known:1,...fields}});
        assert.match(html,/생사 명시 1건/);
        assert.doesNotMatch(html,/PRIVATE|Infinity|근거로 쓴 항목|사건 서술에서 확인한 생사|개별 설정/);
    }
});
