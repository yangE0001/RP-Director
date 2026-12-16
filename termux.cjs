// Run explicitly from a stopped, personal SillyTavern installation. Never runs in the web client.
const fs=require('node:fs');
const path=require('node:path');
const os=require('node:os');
function regular(file){
    if(!fs.lstatSync(file).isFile())throw Error(file+' 일반 파일이 필요해.');
}
function directory(dir){
    if(!fs.existsSync(dir))fs.mkdirSync(dir,{mode:0o700});
    if(!fs.lstatSync(dir).isDirectory())throw Error(dir+' 폴더를 확인해줘.');
}
function atomic(file,content){
    const temp=file+'.rpd-'+process.pid;
    fs.writeFileSync(temp,content,{flag:'wx',mode:0o600});
    try{fs.renameSync(temp,file);}
    catch(e){fs.rmSync(temp,{force:true});throw e;}
}
function main(){
    if(process.argv.length!==3 || process.argv[2]!=='--enable'){
        console.log('개인 실리태번 서버를 종료하고 서버 플러그인을 허용하려면 --enable 옵션을 사용해줘.');
        return;
    }
    regular('server.js');
    regular('config.yaml');
    const config=fs.readFileSync('config.yaml','utf8');
    const settings=[...config.matchAll(/^enableServerPlugins:[ \t]*(true|false)[ \t]*(?:#[^\r\n]*)?\r?$/gm)];
    if(settings.length!==1||/^---/m.test(config)||config.match(/^enableServerPlugins:/gm)?.length!==1)
        throw Error('config.yaml의 enableServerPlugins 설정을 자동 확인할 수 없어. README 수동 설치를 참고해줘.');
    const enable=settings[0][1]==='false';
    const folder='plugins/rp-director-jev',dest=folder+'/index.mjs';
    const source=path.join(__dirname,'optional/rp-director-jev/index.mjs');
    regular(source);
    const next=fs.readFileSync(source,'utf8');
    directory('plugins');
    if(enable && fs.readdirSync('plugins').some(x=>!['rp-director-jev','.gitkeep','.gitignore','README.md'].includes(x)))
        throw Error('다른 서버 플러그인이 함께 활성화될 수 있어. plugins 내용을 확인하고 수동 설치해줘.');
    directory(folder);
    if(fs.readdirSync(folder).some(x=>x!=='index.mjs'))throw Error('기존 플러그인 폴더에 다른 파일이 있어. 수동 확인이 필요해.');
    let old;
    if(fs.existsSync(dest)){regular(dest);old=fs.readFileSync(dest,'utf8');}
    if(old===next&&!enable){console.log('이미 설치되어 있어.');return;}
    const backup=fs.mkdtempSync(path.join(os.homedir(),'.rpd-backup-'));
    if(enable)fs.writeFileSync(path.join(backup,'config.yaml'),config,{mode:0o600});
    if(old!==undefined)fs.writeFileSync(path.join(backup,'index.mjs'),old,{mode:0o600});
    console.log('변경 전 백업',backup);
    if(old!==next)atomic(dest,next);
    if(enable)atomic('config.yaml',config.replace(/^(enableServerPlugins:[ \t]*)false/m,'$1true'));
    console.log('설치 완료. 실리태번을 다시 시작하고 Jev 서버 연결에서 서버 플러그인 확인을 눌러줘.');
}
try{main();}catch(e){console.error('설치 중단',e.message);process.exitCode=1;}
