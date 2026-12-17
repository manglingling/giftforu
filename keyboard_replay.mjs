import {readFileSync} from 'node:fs';
import {pathToFileURL} from 'node:url';
import {join} from 'node:path';

const root=process.argv[2];
const {game,initial}=await import(pathToFileURL(join(root,'simulation.js')));
const {tick}=await import(pathToFileURL(join(root,'controls.js')));
const {limit,revives=initial().revives,state,commands}=JSON.parse(readFileSync(0,'utf8'));
const player={...initial(),limit,revives,race:false};
const sim=game(player);
sim.restore(state);
for(const [count,x,y,flags] of commands) {
  for(let frame=0;frame<count;frame++) {
    if(sim.ended) break;
    tick(sim,x,y,flags);
  }
}
process.stdout.write(JSON.stringify(sim.snapshot()));
