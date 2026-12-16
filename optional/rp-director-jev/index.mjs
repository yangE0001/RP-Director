// Same fixed questions as the self-contained server plug-in. Tests verify parity.
export const criteria={
    stalled:'Is the scene stalling despite a clear unresolved objective, with no meaningful new information or emotional change? Quiet progress counts as progress.',
    decision:'Is a real choice for the user still pending after the latest message, so advancing would choose for them?',
    emotional:'Does an unresolved feeling or intimate moment need space for a gentle response before any new plot development?',
    repetition:'Are the last character replies repeating the same action, demand or conclusion even in different words?',
    descriptive:'Are redundant descriptions or repeated inner commentary crowding out meaningful interaction?',
    hook:'Does the user lack a concrete detail, action or emotional opening they could respond to next?'
};
export function payload(state) {
    return {model:'jev-latest',state,questions:Object.fromEntries(
        Object.entries(criteria).map(([k,instructions])=>[k,{type:'noul',instructions}]))};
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
        try {
            const r=await fetch('https://api.typesafe.ai/v1/systemone',{
                method:'POST',redirect:'error',signal:AbortSignal.timeout(10500),
                headers:{Authorization:'Bearer '+key,'Content-Type':'application/json'},
                body:JSON.stringify(payload(state))
            });
            if(!r.ok) return res.sendStatus(r.status>=400?r.status:502);
            const {answers}=await r.json();
            const clean={};
            for(const k of Object.keys(criteria)){
                const n=answers?.[k]?.noul;
                if(!Number.isFinite(n)||n<0||n>1)return res.sendStatus(502);
                clean[k]={type:'noul',noul:n};
            }
            return res.json({protocol:2,answers:clean});
        } catch(e) {return res.sendStatus(e.name==='TimeoutError'?504:502);}
    });
}
