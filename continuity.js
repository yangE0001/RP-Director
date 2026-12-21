// A constrained projection for both models. No book names, person names,
// prose, or private motivations from world info go into these instructions.
import {collectCanon} from './canon.js';
import {checkCanon} from './canon-check.js';

const roles=new Set(['self','mother','father','sister','brother','daughter','son','wife','husband','spouse']);
const states=new Set(['alive','dead','unknown']);
const count=n=>Number.isSafeInteger(n)&&n>=0?Math.min(9999,n):0;
export const flagged=g=>g?.status==='conflict'||g?.status==='review';
export function guardLog(g){
    if(!g||typeof g!=='object')return;
    const result={
        status:['pending','unchecked','conflict','review','clear'].includes(g.status)?g.status:'unchecked',
        reason:['death','alive','relationship'].includes(g.reason)?g.reason:'',
        delivery:['seen','missing'].includes(g.delivery)?g.delivery:'unverified',
        shared:g.shared===true,held:g.held===true,overflow:g.overflow===true
    };
    for(const k of ['scanned','matched','ambiguous','active','loaded','card','known','filtered','originalChecked','originalFound'])result[k]=count(g[k]);
    for(const k of ['used','evidence','history'])if(Number.isSafeInteger(g[k]))result[k]=count(g[k]);
    return result;
}

// A status can be known locally without belonging in this reply. In
// particular, don't use generic family history as a cue to reveal a secret.
const topic={
    mother:/\b(?:mother|mom|mum|mama|mommy|mummy)\b(?!-in-law)|(?<![가-힣])(?:어머니|어머님|엄마|모친)/iu,
    father:/\b(?:father|dad|papa|daddy)\b(?!-in-law)|(?<![가-힣])(?:아버지|아버님|아빠|부친)/iu,
    brother:/\bbrother\b|오빠|남동생|형님/iu,sister:/\bsister\b|누나|언니|여동생/iu,
    daughter:/\bdaughter\b|(?<![가-힣])딸/iu,son:/\bson\b|(?<![가-힣])아들/iu,
    spouse:/\bspouse\b|배우자/iu,wife:/\bwife\b|아내/iu,husband:/\bhusband\b|남편/iu,
    self:/\b(?:alive|dead|death)\b|생사|사망|생존/iu
};
const parents=/\bparents?\b|(?<![가-힣])부모/iu;
const family=/\b(?:family|childhood|as a child|growing up)\b|가족|어릴\s*(?:때|적)|어린\s*시절|유년기/iu;
const followup=/^[“"‘「\s]*(?:(?:그리고|그[때럼]|그래서|왜|그분은|그다음은|계속|어떻게 된 거야|무슨 일이 있었어)(?:요)?|더 말해 ?(?:줘|주세요)|what (?:else|happened)(?: next)?|and(?: then)?|why|go on|tell me more)[?.!…？“”"’」\s]*$/iu;
function focused(facts,{rows=[],actor=''}){
    if(!Array.isArray(rows)||!rows.length)return [];
    const last=rows.at(-1);
    const scene=rows.slice(followup.test(last?.text||'')?-2:-1).filter(row=>
        typeof row?.text==='string'&&(row.role!=='character'||!row.name||row.name===actor));
    function relevant(f,row){
        const text=row.text.normalize('NFKC').trim();
        if(!text)return false;
        const parent=f.relation==='father'||f.relation==='mother';
        if(parent){
            // Avoid disclosing anything about the speaker when the player
            // describes their own parents, or a different named person.
            const pattern=topic[f.relation];
            const m=pattern.exec(text)||parents.exec(text);
            if(m){
                const prefix=text.slice(0,m.index).trimEnd().replace(/(?:\b(?:late|deceased|dear|beloved)|돌아가신|고인이 된|사랑하는)$/iu,'').trimEnd();
                const own=row.role==='user'?/(?:\bmy|\bour|(?<![가-힣])(?:내|제|우리|저희|나의|저의))$/iu:
                    /(?:\byour|(?<![가-힣])(?:네|너희|당신의|너의))$/iu;
                if(own.test(prefix))return false;
                if(f.restricted&&/(?:\b(?:his|her|their|other|another|the|some)|(?<![가-힣])(?:그의|그녀의|그들의|그분의|다른))$/iu.test(prefix))return false;
                const possessor=prefix.match(/([\p{L}-]+)(?:['’]s|의)$/iu)?.[1];
                if(possessor&&!['그','그녀','당신','너','나','저','자신'].includes(possessor)&&
                    !actor.toLowerCase().split(' ').includes(possessor.toLowerCase()))return false;
                return true;
            }
            if(f.restricted)return false;
            if(family.test(text))return true;
        }
        if(f.restricted)return false;
        if(!parent&&topic[f.relation]?.test(text))return true;
        const name=f.subject?.toLowerCase();
        return f.relation!=='self'&&name?.length>=2&&text.toLowerCase().includes(name);
    }
    return facts.filter(f=>scene.some(row=>relevant(f,row)));
}

export function guardInstruction(facts){
    const limits=[];
    for(const f of (Array.isArray(facts)?facts:[]).slice(0,4)){
        if(!roles.has(f?.relation)||!states.has(f.status))continue;
        limits.push(f.relation+' '+(f.explicit===true&&f.status!=='unknown'?f.status:'status unconfirmed'));
    }
    const general='Do not invent deaths, kinship or major backstory, even in passing.';
    return limits.length?general+' Current story time, this speaker only ('+limits.join(', ')+'). Preserve earlier memories. Leave unknowns open. Do not reveal or assume knowledge.':general;
}

export function inspectContinuity(input){
    let result;
    try{result=collectCanon(input);}catch{result={facts:[],error:true};}
    const {facts}=result;
    const guard=guardLog({...result,status:'pending',known:facts.filter(f=>f.explicit).length});
    for(const f of facts)if(['active','loaded','card'].includes(f.source))guard[f.source]++;
    const selected=focused(facts,input);
    guard.used=selected.length;
    return {facts,guard,instruction:guardInstruction(selected),sensitive:selected.some(f=>f.restricted),error:!!result.error};
}
export function inspectReply(text,facts,actor,user){
    try{
        const check=checkCanon(text,facts,{actor,user});
        if(check.status==='clear'&&!facts?.some(f=>f.explicit))return {status:'unchecked',reason:''};
        return check;
    }catch{return {status:'unchecked',reason:''};}
}

// Don't promote an old hallucination by reusing it as evidence, a proposed
// move, or a writer note. Leave existing records, chat and swipes untouched.
export function screen(facts,actor,user){
    const suspect=text=>typeof text==='string'&&text&&flagged(inspectReply(text,facts,actor,user));
    const badRecord=r=>[r?.title,r?.text,r?.cue,r?.trigger,r?.evidence].some(suspect);
    const safeStates=new WeakMap();
    function keepState(state){
        if(!state)return state;
        if(safeStates.has(state))return safeStates.get(state);
        const records=state.records.filter(r=>r.source!=='writer'||r.locked||
            r.actor&&r.actor!==actor||!badRecord(r));
        const kept=records.length===state.records.length?state:{...state,records};
        safeStates.set(state,kept);
        return kept;
    }
    function proposals(plan,writer){
        let filtered=0;
        if(suspect(plan)){plan='';filtered++;}
        if(writer){
            writer={...writer,plan};
            for(const k of ['additions','updates']){
                const items=Array.isArray(writer[k])?writer[k]:[];
                writer[k]=items.filter(r=>!badRecord(r));
                filtered+=items.length-writer[k].length;
            }
        }
        return {plan,writer,filtered};
    }
    return {suspect,keepState,proposals};
}
