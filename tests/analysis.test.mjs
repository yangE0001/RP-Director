import assert from 'node:assert/strict';
import test from 'node:test';
import {scene,study,prose,compose,allowPlan,defaults} from '../director.js';
import {inspectPreset} from '../preset.js';

const npc=(mes,name='서진')=>({mes,name});
const me=mes=>({mes,name:'나',is_user:true});
const info=chat=>({rows:scene(chat),settings:defaults,actor:'서진',study:study(chat,'서진')});
const preset=content=>inspectPreset({mainApi:'textgenerationwebui',powerUserSettings:{sysprompt:{content,enabled:true}}});
test('analysis extracts body before clipping, preserves markup-delimited dialogue, separates meta',()=>{
    const statuses=[
        '<details><summary>상태창</summary><div>stat</div></details>',
        '<status>stat</status>', '<div class="character-status"><div>stat</div>stat</div>',
        '<section hidden>stat</section>', '<div style="display: none;">stat</div>', '<div class="hud">stat</div>',
        '<think>stat</think>', '<!-- stat -->', '[STATUS]stat[/STATUS]', '[OOC: stat]', '(OOC: stat)',
        '<ooc>stat</ooc>', '<script>stat</script>', '\x60\x60\x60json\nstat\n\x60\x60\x60',
    ];
    const chat=[npc('<p>“안녕.”</p><p>문을 열었다.</p>'+statuses.map(s=>s.replace(/\bstat\b/,'stat'.repeat(400))).join('\n')),
        {mes:'secret',is_hidden:true},{mes:'secret',extra:{ooc_chat:true}},{mes:'secret',is_system:true},me('말해 줘. [OOC: stat]')];
    assert.deepEqual(scene(chat).map(r=>r.text),['“안녕.”\n문을 열었다.','말해 줘.']);
    assert.equal(prose('들어왔다. <details><summary>옛날이야기</summary>이야기 본문</details>'),'들어왔다.\n이야기 본문');
    assert.equal(prose('<div>첫 줄</div><div>두 번째</div>'),'첫 줄\n두 번째');
    for(const text of ['[OOC: [1] 누구지?]', '[[OOC: hello]]', '[OOC]secret[/OOC]', '(OOC: what (really) happened?)', '[OOC: 누구지?]', '(OOC: Anything?)', '<ooc>stop</ooc>', '[OOC: unclosed']){
        const args=info([npc('안녕!'),me(text)]);
        assert.equal(args.study.oocOnly,true);
        assert.equal(compose(args).prompt,'');
        assert.equal(allowPlan(args),false);
    }
});
test('sample bounds include both ends, exclude hidden data and use only the chosen swipe',()=>{
    const text='FIRST'+'b'.repeat(700)+'LAST';
    const m={...npc(text),swipes:['obsolete',text],swipe_id:1};
    const a=scene([m])[0];
    assert(a.text.startsWith('FIRST') && a.text.endsWith('LAST') && a.text.length<=600);
    assert(!JSON.stringify(a).includes('obsolete'));
    assert(JSON.stringify(scene(Array.from({length:6},()=>npc('\u0001'.repeat(750))))).length<=12000);
});
test('same-speaker style votes ignore one outlier and never repeat private prose',()=>{
    const story=[npc('He pointed to the window. “Leave it open.”'),npc('나는 농담이라고 말했다. 그리고 나는 웃었다.','B'),
        npc('He looked up. “Now.”'),npc('He turned and watched the sky.'),npc('나는 오늘 낯선 동네에 도착했다.')];
    const a=info(story);
    assert.equal(a.study.samples,4);assert.match(a.study.style,/English, third person, past tense/);
    assert(!a.study.style.includes('window'));
    assert.match(compose(a).prompt,/third person/);
    assert.doesNotMatch(compose({...a,profile:preset('Use first-person narration. Detailed prose.')}).prompt,/third person/);
    const explicit=compose({...a,profile:preset('Use first-person narration. Detailed prose.')});
    assert.match(explicit.prompt,/short clauses/);
    assert.equal(study(story,'B').style,'');
});
test('preset initiative polarity and slow-burn scope distinguish permission and prohibition',()=>{
    const args=info([me('창문을 열어 줘.')]);
    for(const text of ['NPC는 능동적으로 행동한다.', 'NPCs are proactive. Slow burn.']){
        const profile=preset(text);
        assert(allowPlan({...args,profile}));
        assert.match(compose({...args,profile}).prompt,/unfinished task/);
    }
    for(const text of ['NPC는 능동적으로 행동하지 않는다.', '유저가 결정할 때까지 기다린다.', 'Never advance the plot. Be proactive.', 'Wait for the user.']){
        const profile=preset(text);
        assert(!allowPlan({...args,profile}),text);
        assert.doesNotMatch(compose({...args,profile,plan:'OPEN THE STORE'}).prompt,/OPEN THE STORE/);
    }
});
test('streak is recomputed per active conversation and does not count user choices as stalls',()=>{
    const chat=Array.from({length:4},()=>[me('장부는?'),npc('그는 그 자리에서 느긋하게 장부를 들어 올렸다.')]).flat();
    assert.equal(study(chat,'서진').streak,3);
    assert.equal(study(chat,'서진').streak,3);
    assert.equal(study(chat.slice(2),'서진').streak,2);
    chat.at(-1).mes='어느 쪽으로 갈래?';
    assert.equal(study(chat,'서진').progress,'선택 대기');
    assert.equal(study(chat,'서진').streak,0);
    chat.at(-1).mes='그는 조용히 차를 마셨다.';
    assert.equal(study(chat,'서진').progress,'감정 유지');
});
test('graded analysis and controls change a live prompt, with choices overriding even high initiative',()=>{
    const a=info([npc('그는 문을 열었다.'),me('용의자의 알리바이를 확인해.')]);
    assert.equal(a.study.genre,'추리');
    assert.equal(study([me('세이렌의 마력은?')]).genre,'판타지');
    const mid=compose({...a,scores:{emotional:.63,descriptive:.51}});
    assert(mid.notes.includes('감정선 가볍게 유지'));
    assert(mid.notes.includes('묘사 중복 억제'));
    assert(!allowPlan({...a,scores:{emotional:.63}}));
    const manual=compose({...a,settings:{autonomy:'high',resolution:'fast',relationship:'slow',clues:'active',mistakes:'active'}});
    assert.match(manual.prompt,/investigation/);
    assert.match(manual.prompt,/trust changes gradual/);
    assert.match(manual.prompt,/due consequence/);
    const hold=compose({...a,settings:{intensity:'high',autonomy:'high',clues:'active'},scores:{decision:.75},plan:'NEW PLOT'});
    assert.doesNotMatch(hold.prompt,/NEW PLOT|established clue|unfinished task/);
});
test('memory stays intact while low priority data is omitted under pressure',()=>{
    const a=info([me('안녕!')]);
    const memory='Reference notes: '+JSON.stringify([['promise','서진','전화하기']]);
    const result=compose({...a,memory,lore:{text:'LORE'.repeat(900)},plan:'say {{user}}'});
    assert(result.prompt.includes(memory));
    assert.doesNotMatch(result.prompt,/LORE|\{\{/u);
    assert(result.notes.some(n=>n.includes('분량 제한')));
    const excerpt=compose({...a,lore:{text:'Some "quoted" text.\nSecond row.'}});
    assert.equal(JSON.parse(excerpt.prompt.split('in it: ').at(-1)),'Some "quoted" text.\nSecond row.');
});
