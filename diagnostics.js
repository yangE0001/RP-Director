// These are local observations or optional writer feedback, not Jev scores.
// Omit unknowns. The caller never saves texts, cues, or names in this object.
export const metrics={
    initiative:'NPC 주도성',progress:'표현 변화',emotion:'감정 강도 변화',
    drift:'문체 이탈',opportunity:'행동 제안 가능',rapport:'관계 급진전 우려',
    conflict:'설정 충돌 우려',diversity:'행동 표현 다양성'
};
const number=x=>Number.isFinite(x)&&x>=0&&x<=1;
function similarity(a,b){
    const set=v=>new Set(v),union=new Set([...a,...b]);
    if(!a.length||!b.length)return undefined;
    const other=set(b);
    return 1-[...set(a)].filter(v=>other.has(v)).length/union.size;
}
function stems(text){
    return text.normalize('NFC').toLowerCase().match(/[a-z]{3,}|[가-힣]{2,}/gu)||[];
}
const actions=/\b(?:turn|walk|open|close|set|look|watch|step|reach|give|take|sit|stand|hold|wait|drop|point|nod|shake|move|press|pick|pull|push|write|call|ask|say|offer|sigh|exhale|stare|glance|[a-z]{3,}ed|[a-z]{3,}ing)(?:s|ed|ing)?\b|건네|건넸|다가|걸어|고개|바라|내밀|돌리|돌렸|열었|닫았|내려놓|움직|쳐다|응시|한숨|숨을|가리|대답|기다|[가-힣]{1,6}(?:했다|었다|았다|한다|는다)/giu;
const verbs=t=>(t.toLowerCase().match(actions)||[]).map(v=>v.replace(/(?:ed|ing|s|했다|었다|았다|한다|는다)$/u,'')).filter(Boolean);
export function observations(t,permitted){
    const out={},speaker=t.speaker??t.actor;
    const prior=t.previousScores?.emotional,now=t.scores?.emotional;
    if(number(prior)&&number(now))out.emotion=Math.abs(now-prior);
    if(number(t.study?.drift))out.drift=t.study.drift;
    if(typeof permitted==='boolean')out.opportunity=permitted?1:0;
    const replies=t.rows?.filter(x=>x.role==='character'&&x.name===speaker).slice(-2)||[];
    if(replies.length===2){
        const pairs=replies.map(x=>stems(x.text));
        if(pairs.every(p=>p.length>=4))out.progress=similarity(...pairs);
        const moves=replies.map(x=>verbs(x.text));
        if(moves.every(p=>p.length))out.diversity=similarity(...moves);
    }
    for(const key of ['initiative','rapport','conflict']){
        const n=t.writer?.extra?.[key];if(number(n))out[key]=n;
    }
    return out;
}
export function estimatedTokens(text){
    // A deliberately rough display-only estimate; no network tokenizer call.
    if(!text)return 0;
    const ascii=text.match(/[\x00-\x7f]/g)?.length||0;
    return Math.ceil(ascii/4+(text.length-ascii)*1.25);
}
export function annotate(draft,t,permitted){
    const loreCount=draft.notes?.includes('설정 참조')?t.lore?.sources?.length||0:0;
    return {...draft,calls:t.calls,chars:draft.prompt?.length||0,tokens:estimatedTokens(draft.prompt),
        previousScores:t.previousScores,refs:(t.refs||0)+loreCount,extra:observations(t,permitted)};
}
