import {spawn} from 'node:child_process';
import {fileURLToPath} from 'node:url';

const script=fileURLToPath(new URL('./gifts_server.py',import.meta.url));
const windows=process.platform==='win32';
const args=[...(windows?['-3']:[]),script,'--serve-web','--port',process.env.ASTRAL_PORT||'0'];
if(process.argv.includes('--open')) args.push('--open');
const preview=spawn(windows?'py':'python3',args,{stdio:'inherit',windowsHide:true});
preview.on('error',error=>{console.error(error.message);process.exitCode=1;});
preview.on('exit',code=>{process.exitCode=code??1;});
