import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import {spawnSync} from 'node:child_process';
import {fileURLToPath} from 'node:url';
const script=fileURLToPath(new URL('../termux.cjs',import.meta.url));
test('Termux installer requires opt-in, refuses other plug-ins, preserves config and backs up updates',()=>{
    const cwd=fs.mkdtempSync(os.tmpdir()+'/rpd-test-');
    const config='# comment\r\nenableServerPlugins: false # off\r\nport: 8002\r\n';
    const run=(...args)=>spawnSync(process.execPath,[script,...args],{cwd,env:{...process.env,HOME:cwd}});
    try{
        fs.writeFileSync(cwd+'/server.js','');
        fs.writeFileSync(cwd+'/config.yaml',config);
        run();assert(!fs.existsSync(cwd+'/plugins'));
        fs.mkdirSync(cwd+'/plugins/other',{recursive:true});
        assert.equal(run('--enable').status,1);
        assert.equal(fs.readFileSync(cwd+'/config.yaml','utf8'),config);
        fs.rmdirSync(cwd+'/plugins/other');
        assert.equal(run('--enable').status,0);
        assert.equal(fs.readFileSync(cwd+'/config.yaml','utf8'),config.replace('false','true'));
        const target=cwd+'/plugins/rp-director-jev/index.mjs';
        assert(fs.existsSync(target));
        assert.equal(run('--enable').status,0);
        fs.writeFileSync(target,'older');
        assert.equal(run('--enable').status,0);
        const backups=fs.readdirSync(cwd).filter(f=>f.startsWith('.rpd-backup-'));
        assert.equal(backups.length,2);
        for(const file of ['config.yaml','index.mjs']){
            const backup=backups.map(dir=>cwd+'/'+dir+'/'+file).find(f=>fs.existsSync(f));
            assert.equal(fs.readFileSync(backup,'utf8'),file==='config.yaml'?config:'older');
        }
    }finally{fs.rmSync(cwd,{recursive:true,force:true});}
});
