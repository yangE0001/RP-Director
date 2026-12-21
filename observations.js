// Allow only fixed measurement names in persisted diagnostics. The family
// breakdown belongs to the current, explicitly unmasked view only.
export const stages={lore:'설정 대조·발췌',jev:'Jev',writer:'작가',helper:'기존 AI',reply:'출력 대조'};
export const categories={speed:'속력',crew:'선원 수',duration:'소요 시간',saving:'단축 기간',rank:'등급',bounty:'현상금',date:'날짜',
    occupation:'직업',species:'종족',capital:'수도',port:'모항'};
export function timingsOf(values){
    const out={};
    for(const k of Object.keys(stages)){
        const v=values?.[k];
        if(Number.isFinite(v)&&v>=0&&v<=3600000)out[k]=Math.round(v);
    }
    return Object.keys(out).length?out:undefined;
}
export function worldSummary(result){
    if(!result||!['matched','conflicts','uncertain'].every(k=>Array.isArray(result[k])))return;
    const out={};
    for(const k of ['matched','conflicts','uncertain']){
        out[k]=Object.keys(categories).filter(name=>result[k].includes(name));
    }
    return out;
}
export function formatTimes(values){
    return Object.entries(timingsOf(values)||{}).map(([key,v])=>stages[key]+' '+v+' ms').join(' · ');
}
const relatives={self:'본인',mother:'어머니',father:'아버지',brother:'남자 형제',sister:'여자 형제',
    son:'아들',daughter:'딸',husband:'남편',wife:'아내',spouse:'배우자'};
export function familyDetails(facts,settings){
    if(settings?.spoilers!=='off')return;
    const details=facts.filter(f=>Object.hasOwn(relatives,f.relation)&&f.explicit&&['alive','dead'].includes(f.status))
        .map(f=>relatives[f.relation]+' · '+(f.status==='dead'?'사망':'생존'));
    return details.length?details:undefined;
}
