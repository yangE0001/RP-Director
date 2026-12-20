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

const relay='/api/plugins/rp-director-jev';
function fail(safeMessage) {
    const e=new Error(safeMessage);
    e.safeMessage=safeMessage;
    throw e;
}
async function post(url,body,headers,signal,server){
    if(signal?.aborted)throw new DOMException('취소','AbortError');
    let response;
    try{
        response=await fetch(url,{method:'POST',signal,redirect:'error',
            credentials:server?'same-origin':'omit',referrerPolicy:'no-referrer',
            headers,body:JSON.stringify(body)});
    }catch(e){
        if(signal?.aborted)throw new DOMException('취소','AbortError');
        if(e?.name==='TimeoutError')throw new DOMException('Timeout','TimeoutError');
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
    try{
        const data=await response.json();
        if(signal?.aborted)throw new DOMException('취소','AbortError');
        return data;
    }catch(e){
        if(signal?.aborted)throw new DOMException('취소','AbortError');
        if(e?.name==='TimeoutError')throw new DOMException('Timeout','TimeoutError');
        fail('JSON 응답을 읽을 수 없어. 서버와 로그인 상태를 확인해줘.');
    }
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
    if(server&&data?.protocol!==undefined&&data.protocol!==2)fail('서버 플러그인 버전 확인 필요');
    const scores=validScores(data?.answers,server&&data?.protocol===undefined);
    if(!scores)throw Error('Jev 응답 형식 오류');
    return scores;
}
