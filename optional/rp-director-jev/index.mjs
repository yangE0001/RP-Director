function payload(state) {
    return { model:'jev-latest', state, questions:{
        stalled:{type:'noul', instructions:'Do the latest character replies repeat an action or conclusion without meaningful change?'},
        decision:{type:'noul', instructions:'Is an unresolved decision reserved for the user, such that proceeding would decide for them?'}
    }};
}
export const info={id:'rp-director-jev', name:'RP Director Jev', description:'Admin-only TypeSafe evaluations for RP Director'};
export async function init(router) {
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
            if(!r.ok) return res.sendStatus(r.status);
            const {answers}=await r.json();
            return res.json({answers});
        } catch {return res.sendStatus(502);}
    });
}
