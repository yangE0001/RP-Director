// Read-only, local heuristics. Never copy preset text into chat metadata or provider calls.
const detectors = {
    pace: /slow[ -]?burn|\bpac(?:e|ing)\b|\b(?:slowly|gradually|unhurried|fast[- ]paced)\b|슬로[우]?\s*번|점진|천천히|전개\s*속도|빠른\s*전개|호흡을/iu,
    detail: /\b(?:descript\w*|verbosity|concise|succinct|detailed|sensory|word count|paragraphs?|sentences?|prose)\b|\d+\s*(?:words?|tokens?|자|단어|문장|문단)|묘사|분량|문체|간결|장문|짧게|서술량/iu,
    initiative: /(?:proactive|initiative|agency of npc|autonom\w+|(?:advance|progress|drive|move|push).{0,26}(?:plot|scene|story|narrative)|wait for (?:the )?(?:user|player)|(?:do not|never|avoid).{0,30}(?:introduce|initiate|progress|advance)|능동|주도|자율|사건.{0,12}(?:발생|추가)|(?:전개|서사|이야기|장면).{0,14}(?:진행|금지|전진|끌어|이끌|기다))/iu,
    format: /<\/?(?:response|status|output|scene)|format|html|markdown|json|상태창|형식|출력 양식|태그/iu,
    pov: /(?:first|third|second).{0,4}person|perspective|pov\b|point of view|시점|인칭/iu,
    agency: /(?:never|avoid|do not|don't).{0,60}(?:user|player)|(?:user|player).{0,18}(?:agency|autonomy)|(?:유저|사용자|플레이어).{0,35}(?:대행|대신|결정권|금지|통제)/iu,
    repetition: /repeti|repea(?:t|ting)|redundan|반복|중복|되풀이/iu,
};
const labels={pace:'속도',detail:'묘사·분량',initiative:'주도권',format:'형식',pov:'시점',agency:'유저 자율성',repetition:'반복'};
// Distinguish positive guidance, explicit boundaries, and unclassified mentions.
// Denials win if clauses disagree. The raw text never leaves this module.
function meaning(input, rules, unknown){
    if(unknown)return {initiative:'unknown', pace:'unknown', detail:'unknown',style:'unknown'};
    const denied=/(?:\b(?:never|cannot|must not|do not|don't|avoid|forbid\w*|no|not)\b[^.!?\n;]{0,60}(?:proactive|initiat|autonom|progress|advanc|introduc|push|drive|new (?:events|scenes|plot))|(?:proactive|initiative|advancement|autonomy)[^.!?\n;]{0,25}(?:forbidden|prohibited|disabled)|\b(?:wait|pause|stop) (?:until|for) (?:the )?(?:user|player)|(?:사용자|유저|플레이어)[^.!?\n;]{0,30}(?:기다|때까지|결정 후)|(?:능동|주도|자율|전개|진행|사건)[^.!?\n;]{0,35}(?:금지|하지\s*마|않|말 것|제한|안\s*됨|없다))/iu;
    const positive=/(?:\b(?:proactive|initiative|autonomous|autonomously)\b|(?:advance|drive|move|push)[^.!?\n;]{0,18}(?:scene|plot|story|narrative)|능동|자발|주도|자율|(?:서사|이야기|장면).{0,10}(?:진행|이끌))/iu;
    const slowBurn=/slow[ -]?burn|슬로[우]?\s*번/giu;
    const paceText=input.replace(slowBurn,'');
    const paced=detectors.pace.test(paceText);
    return {
        initiative:denied.test(input)?'forbid':positive.test(input)?'support':rules.initiative?'unclear':'none',
        pace:paced?'explicit':rules.pace?'relationship':'none',
        detail:rules.detail?'explicit':'none',
        register:/존댓말|반말|경어|높임말|하[게오]체|\b(?:polite|casual|formal|informal) (?:dialogue|speech|tone|language)\b/iu.test(input),
        quotes:/따옴표|인용부호|대사\s*부호|\b(?:quotes?|quotation marks?)\b/iu.test(input),
        statusFormat:/상태창|<status|\bstatus (?:window|bar|panel)\b/iu.test(input)
            &&!/(?:no|never|disable|do not|omit)[^.!?\n]{0,30}\bstatus\b|상태창[^.!?\n]{0,18}(?:금지|생략|제거|제외|않|말|마)/iu.test(input),
        noQuestions:/(?:\b(?:do not|don't|never|avoid|no)\b[^.!?\n]{0,32}\b(?:ask|questions?)\b|질문[^.!?\n]{0,18}(?:금지|않|말|마))/iu.test(input),
        style:rules.pov||/\b(?:language|voice|prose|style|tense|narrat\w* person)\b|문체|시제|말투|언어|한국어|영어/iu.test(input)?'explicit':'none',
    };
}
let previous;
export function inspectPreset(ctx,type='normal'){
    let name='', source=[], unknown=false;
    if(ctx.mainApi==='openai'){
        const s=ctx.chatCompletionSettings||{};
        name=s.preset_settings_openai||'Chat Completion';
        const order=s.prompt_order?.find(x=>String(x.character_id)==='100001')?.order;
        if(!Array.isArray(order)||!Array.isArray(s.prompts))unknown=true;
        else{
            const prompts=new Map(s.prompts.map(p=>[p.identifier,p]));
            for(const item of order){
                const p=prompts.get(item.identifier);
                if(!item.enabled||!p||p.marker||!p.content)continue;
                if(p.injection_trigger?.length&&!p.injection_trigger.includes(type||'normal'))continue;
                source.push(p.content);
            }
        }
    }else{
        const s=ctx.powerUserSettings||{};
        name=s.context?.name||s.sysprompt?.name||'Text Completion';
        if(s.sysprompt?.enabled)source.push(s.sysprompt.content,s.sysprompt.post_history);
        if(s.instruct?.enabled)source.push(s.instruct.story_string_prefix,s.instruct.story_string_suffix);
        source.push(s.context?.story_string);
        unknown=!!ctx.mainApi&&!s.context&&!s.sysprompt;
    }
    const text=source.filter(x=>typeof x==='string').join('\n');
    unknown ||= text.length>160000;
    const input=text.slice(0,160000).replace(/\{\{\{?\s*[#/]?(?:if\s+)?(?:description|charDescription|personaDescription|personality|scenario|anchorAfter|anchorBefore)\s*\}\}\}?/giu,' ');
    if(previous?.input===input&&previous.name===name&&previous.unknown===unknown)return previous.result;
    const rules=Object.fromEntries(Object.entries(detectors).map(([k,re])=>[k,re.test(input)]));
    const notes=Object.keys(rules).filter(k=>rules[k]).map(k=>labels[k]+' 존중');
    if(unknown){
        rules.detail=rules.pace=rules.initiative=true;
        notes.push('구조 확인 제한 · 속도·묘사·주도권 보류');
    }
    if(!notes.length)notes.push('명시적 규칙 미감지');
    const policy=meaning(input,rules,unknown);
    if(policy.initiative==='forbid')notes.push('주도 제한 우선');
    if(policy.initiative==='support')notes.push('능동 행동 지원');
    if(policy.pace==='relationship')notes.push('관계 속도만 유지');
    const result={name,notes,rules,policy};
    previous={input,name,unknown,result};
    return result;
}
