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

const relay='/api/plugins/rp-director-jev';
function fail(safeMessage) {
    const e=new Error(safeMessage);
    e.safeMessage=safeMessage;
    throw e;
}
async function post(url,body,headers,signal,server){
    let response;
    try{
        response=await fetch(url,{method:'POST',signal,redirect:'error',
            credentials:server?'same-origin':'omit',referrerPolicy:'no-referrer',
            headers,body:JSON.stringify(body)});
    }catch(e){
        if(signal.aborted)throw e;
        fail(server?'서버 연결 실패 · 실리태번 주소와 플러그인을 확인해줘.':
            '직접 요청 실패 · 브라우저 제한 또는 네트워크 오류 가능. 서버 연결을 확인해줘.');
    }
    if(!response.ok){
        const hint={
            400:'요청 데이터 또는 키 형식 확인',401:'키 인증 실패',
            403:server?'관리자 권한 또는 세션 확인':'접근 거부',
            404:server?'서버 플러그인 설치·업데이트 후 재시작 필요':'API 경로 확인',
            422:'요청 형식 확인',429:'호출 한도 초과',502:'서버에서 TypeSafe 연결이나 응답 처리 실패',
            503:'키 설정 또는 서비스 상태 확인',504:'서버 대기 시간 초과',529:'서비스 과부하'
        };
        fail('HTTP '+response.status+' · '+(hint[response.status]||'요청 실패'));
    }
    try{return await response.json();}
    catch{fail('JSON 응답을 읽을 수 없어. 서버와 로그인 상태를 확인해줘.');}
}
export async function probeServer(headers,signal){
    const result=await post(relay+'/health',{},headers,signal,true);
    if(result?.plugin!=='rp-director-jev'||result?.protocol!==2)fail('서버 플러그인 버전 확인 필요');
    return '서버 플러그인 확인 완료 · API 인증은 예문 테스트로 확인해줘.';
}

export async function requestJev(state,key,server,headers,signal) {
    if(!server&&!key)throw Error('Jev 키가 없어');
    const data=server
        ?await post(relay+'/evaluate',{state,...(key?{apiKey:key}:{})},headers,signal,true)
        :await post('https://api.typesafe.ai/v1/systemone',payload(state),
            {'Content-Type':'application/json',Authorization:'Bearer '+key},signal,false);
    const answers=data?.answers;
    const scores={};
    const ids=server && !data?.protocol && answers && Object.keys(answers).length===2
        ? ['stalled','decision'] : Object.keys(criteria);
    for(const id of ids){
        const n=answers?.[id]?.noul;
        if(!Number.isFinite(n)||n<0||n>1)throw Error('Jev 응답 형식 오류');
        scores[id]=n;
    }
    return scores;
}
