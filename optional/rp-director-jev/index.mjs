// This block is duplicated in the standalone relay. Contract tests exercise both.
export const criteria={
    stalled:'Compare completed character replies with their preceding inputs. Does the interaction keep returning to the same position? A changed feeling, tactic or fact is progress. Necessary waiting is not stalling.',
    decision:'After the latest input, is an unresolved choice reserved for the user? Score high only if advancing would decide for them. A request already answered is not pending.',
    emotional:'Does an unresolved feeling need room for an in-character response before the plot moves? Count quiet emotional progress even without a new event.',
    repetition:'Do recent character replies repeat a tactic, demand or conclusion without consequence? A persistent mistake or misunderstanding with new behavior is not repetition.',
    descriptive:'Do repetitive descriptions or inner commentary crowd out an answer or action? Ignore formatting and the mere length of detailed prose.',
    hook:'Does the user lack anything to respond to? An observable clue, gesture, emotional opening or choice is sufficient even without an explicit question.'
};
export function payload(state) {
    return {model:'jev-latest',state,questions:Object.fromEntries(
        Object.entries(criteria).map(([k,instructions])=>[k,{type:'noul',instructions}]))};
}

// Never turn a missing measurement into zero. A choice verdict is required
// to avoid increasing initiative when the user might still need to decide.
function validScores(answers,legacy=false) {
    if(!answers||typeof answers!=='object'||Array.isArray(answers))return null;
    const scores={};
    for(const id of Object.keys(criteria)){
        const value=answers[id];
        if(!value||typeof value!=='object'||Array.isArray(value))continue;
        if(value.type!==undefined&&value.type!=='noul')continue;
        const n=value.noul;
        if(Number.isFinite(n)&&n>=0&&n<=1)scores[id]=n;
    }
    if(scores.decision===undefined)return null;
    if(legacy&&Object.keys(answers).length===2&&scores.stalled!==undefined)return scores;
    return Object.keys(scores).length>=3?scores:null;
}

export const info={id:'rp-director-jev', name:'RP Director Jev', description:'Admin-only TypeSafe evaluations for RP Director'};
export async function init(router) {
    router.post('/health',(req,res)=>{
        if(!req.user?.profile?.admin)return res.sendStatus(403);
        return res.json({plugin:info.id,protocol:2});
    });
    router.post('/evaluate',async(req,res)=>{
        if(!req.user?.profile?.admin) return res.sendStatus(403);
        const input=req.body?.apiKey;
        if(input!==undefined && (typeof input!=='string'||!/^[!-~]{1,2048}$/.test(input)))return res.sendStatus(400);
        const key=input||process.env.TYPESAFE_API_KEY?.trim();
        if(!key) return res.sendStatus(503);
        const state=req.body?.state;
        if(typeof state!=='string'||!state.length||state.length>12000) return res.sendStatus(400);
        const control=new AbortController();
        const cancel=()=>control.abort();
        res.once?.('close',cancel);
        const timer=setTimeout(cancel,10500);
        try {
            const r=await fetch('https://api.typesafe.ai/v1/systemone',{
                method:'POST',redirect:'error',signal:control.signal,
                headers:{Authorization:'Bearer '+key,'Content-Type':'application/json'},
                body:JSON.stringify(payload(state))
            });
            if(!r.ok) return res.sendStatus(r.status>=400?r.status:502);
            const scores=validScores((await r.json())?.answers);
            if(!scores)return res.sendStatus(502);
            const answers=Object.fromEntries(Object.entries(scores).map(([k,noul])=>[k,{type:'noul',noul}]));
            return res.json({protocol:2,answers});
        } catch(e) {
            if(!res.destroyed&&!res.writableEnded)return res.sendStatus(control.signal.aborted||e?.name==='TimeoutError'?504:502);
        } finally{
            clearTimeout(timer);
            res.off?.('close',cancel);
        }
    });
}
