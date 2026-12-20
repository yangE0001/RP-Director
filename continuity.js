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
    return result;
}

export function guardInstruction(facts){
    const limits=[];
    for(const f of (Array.isArray(facts)?facts:[]).slice(0,4)){
        if(!roles.has(f?.relation)||!states.has(f.status))continue;
        limits.push(f.relation+' '+(f.explicit===true&&f.status!=='unknown'?f.status:'status unconfirmed'));
    }
    const general='Do not invent deaths, kinship or major backstory, even in passing.';
    return limits.length?general+' Continuity for this speaker only ('+limits.join(', ')+'). Leave unknowns open. Do not reveal or assume knowledge.':general;
}

export function inspectContinuity(input){
    let result;
    try{result=collectCanon(input);}catch{result={facts:[],error:true};}
    const {facts}=result;
    const guard=guardLog({...result,status:'pending',known:facts.filter(f=>f.explicit).length});
    for(const f of facts)if(['active','loaded','card'].includes(f.source))guard[f.source]++;
    return {facts,guard,instruction:guardInstruction(facts),error:!!result.error};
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
