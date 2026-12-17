// Reusable illustrated scenery for the four tabletop games.
const range=(n,fn)=>Array.from({length:n},(_,i)=>fn(i)).join('')
function wrap(content) {
  return `<svg class="arcade-panorama" viewBox="0 0 640 132" aria-hidden="true" preserveAspectRatio="xMidYMid slice">${content}</svg>`
}
const stars=range(35,i=>`<circle cx="${(37+i*173)%635}" cy="${(41+i*29)%86}" r="${i%4===0?2:1}" fill="#fff6cd"/>`)
export const engine=`<g stroke="#34244b" stroke-width="3">
  <path d="M4 33V4H37V16H67Q76 16 76 26V35Z" fill="#ff9953"/>
  <path d="M0 6V0H42V6M55 15V6H52V2H68V6H65V15" fill="#ffdb64"/>
  <path d="M11 11H29V24H11Z" fill="#a8ffef"/><path d="M45 17V32M64 18V33" stroke="#fff9b2"/>
  <path d="M1 34H78L84 41H1Z" fill="#e65d56"/>
  <circle cx="19" cy="39" r="10" fill="#9278bb"/><circle cx="56" cy="39" r="9" fill="#9278bb"/>
  <path d="M19 39H56" stroke-width="5" stroke="#ffe19a"/>
  <circle cx="76" cy="23" r="5" fill="#fff9b2"/>
</g>`
function rails() {
  return wrap(`<defs><linearGradient id="train-sky" x2="0" y2="1"><stop stop-color="#192753"/><stop offset="1" stop-color="#9a72b9"/></linearGradient></defs>
    <rect width="640" height="132" fill="url(#train-sky)"/>${stars}
    <g transform="translate(520 53) rotate(-22)"><circle r="39" fill="#ffe3a3"/><path d="M-36-15Q0-3 36-15M-36 13Q0 26 36 13" stroke="#ffb674" fill="none" stroke-width="10"/>
    <path d="M-39-9C-97-4-81 11 0 11S95-4 39-9" stroke="#ffeecb" stroke-width="6" fill="none"/></g>
    <path d="M0 95 95 35 177 80 228 46 361 104 418 57 521 107 640 47V132H0Z" fill="#4b467e"/>
    ${range(25,i=>`<g transform="translate(${i*27} ${70+i*13%30})"><path d="M0 72V0H25V72" fill="#232c59"/><path d="M5 7h5m4 0h5M5 15h5" stroke="#fdce8a" stroke-width="4"/></g>`)}
    <g fill="#191938"><rect y="94" width="640" height="10"/>${range(11,i=>`<path d="M${i*64} 132v-30h64v30h-5a27 27 0 0 0-54 0Z"/>`)}</g>
    <path d="M0 95H640" stroke="#ffd46f" stroke-width="3"/>
    <g class="arc-train"><g transform="translate(0 46)">${engine}</g>
      <g fill="#ffede4" opacity=".76"><circle cx="57" cy="38" r="6"/><circle cx="43" cy="28" r="9"/><circle cx="23" cy="23" r="12"/></g>
      ${range(2,i=>`<g transform="translate(${-78-i*78} 54)"><rect width="74" height="35" rx="7" fill="#6b62b1" stroke="#25254c" stroke-width="4"/><path d="M10 14h54" stroke="#ffdf86" stroke-width="14" stroke-dasharray="13 6"/><circle cx="14" cy="35" r="6" fill="#232445"/><circle cx="58" cy="35" r="6" fill="#232445"/></g>`)}
    </g>`)
}
function kitchen() {
  const jars=range(6,i=>`<g transform="translate(${94+i*72+(i>=3?106:0)} 54)"><rect x="-16" width="32" height="37" rx="7" fill="${['#f49952','#ed6460','#80baa1'][i%3]}"/><rect x="-18" y="-6" width="36" height="9" rx="3" fill="#ffda8a"/><rect x="-10" y="10" width="20" height="12" rx="4" fill="#fff1bb"/></g>`)
  return wrap(`<rect width="640" height="132" fill="#a35340"/>
    <path stroke="#e7966f" stroke-width="16" d="M0 93H640M0 26H640"/>
    ${jars}
    <path d="M0 103h640v29H0Z" fill="#f8ad67"/><path d="M0 119h640v13H0Z" fill="#bd6541"/>
    ${range(12,i=>`<path fill="${i%2?'#f9cc8a':'#ea6750'}" d="M${i*54} 0h54v12a27 19 0 1 1-54 0Z"/>`)}
    <g class="arc-chef">
      <path d="M252 86 245 36Q248 20 282 43H355Q392 18 395 36L389 86Z" fill="#ffb054" stroke="#743445" stroke-width="5"/>
      <rect x="252" y="41" width="136" height="80" rx="39" fill="#ffbd68" stroke="#753747" stroke-width="4"/>
      <path d="M276 110Q278 76 320 82Q360 75 364 110Z" fill="#fff2c7"/>
      <path d="M277 47Q248 11 292 16Q316-10 342 15Q391 5 364 47L361 58H279Z" fill="#fff6d8" stroke="#88433c" stroke-width="4"/>
      <path d="M295 35l3 17m42-17-2 17" stroke="#ebc4a3" stroke-width="5" stroke-linecap="round"/>
      <path d="M295 74v8m50-8v8" stroke="#49243b" stroke-width="8" stroke-linecap="round"/>
      <path d="M309 89q5 10 11 0q6 10 11 0" fill="none" stroke="#6b3540" stroke-width="3"/>
      <path d="M273 89h11m72 0h11" stroke="#f38767" stroke-width="8" stroke-linecap="round"/>
    </g>
    <g fill="#ffe3ab" stroke="#88403d" stroke-width="4"><rect x="252" y="101" width="30" height="21" rx="10"/><rect x="358" y="101" width="30" height="21" rx="10"/></g>`)
}
function candy() {
  return wrap(`<rect width="640" height="132" fill="#be79b0"/>${stars}
    <path d="M0 68Q89-4 190 64T405 61T640 45V132H0Z" fill="#f9acc0"/>
    <path d="M0 102Q86 51 218 101T423 99T640 81V132H0Z" fill="#ffe2c2"/>
    ${[88,163,478,565].map((x,i)=>`<g transform="translate(${x} ${i%2?54:38}) rotate(${i%2?14:-15})">
      <path d="M0 16V120" stroke="white" stroke-width="10"/>
      <circle r="35" fill="${i%2?'#6fcfdb':'#f45e8a'}" stroke="#fff5e3" stroke-width="4"/>
      <path d="M0 0c-15 1-8-20 6-12S16 14-1 16C-32 17-32-28-2-30" fill="none" stroke="#fff2d8" stroke-width="8" stroke-linecap="round"/></g>`).join('')}
    <g class="arc-sweets">
      <path d="M283 40Q221-20 296 14L323 62 343 10Q414-9 360 44Z" fill="#fff7e7" stroke="#ac5276" stroke-width="4"/>
      <rect x="261" y="32" width="118" height="77" rx="35" fill="#fff7e7" stroke="#ac5276" stroke-width="4"/>
      <path d="M297 55v8m46-8v8" stroke="#552947" stroke-width="9" stroke-linecap="round"/>
      <path d="M312 65q8 11 16 0" stroke="#813b58" stroke-width="4" fill="none"/>
      <path d="M277 70h11m64 0h11" stroke="#ffadc3" stroke-width="9" stroke-linecap="round"/>
    </g>
    <path d="M240 85H400L380 132H260Z" fill="#ed568c" stroke="#ab3564" stroke-width="4"/>
    <rect x="232" y="82" width="176" height="17" rx="7" fill="#ff898f"/>
    <path d="M320 85v47" stroke="#ffde85" stroke-width="24"/>
    <path d="M320 92C249 36 263 123 320 97C380 127 399 38 320 92Z" fill="#ffd565" stroke="#f0a046" stroke-width="4"/>`)
}
function sort() {
  return wrap(`<rect width="640" height="132" fill="#78c4c6"/><circle cx="478" cy="38" r="26" fill="#fff3ad"/>
    <path d="M0 69Q112 12 222 70T423 73T640 38V132H0Z" fill="#b8dc86"/>
    <path d="M0 103Q176 48 335 103T640 84V132H0Z" fill="#58b78c"/>
    ${[42,116,181,450,536,595].map((x,i)=>`<g transform="translate(${x} ${i%2?57:36})"><rect x="-6" y="30" width="12" height="49" fill="#825852"/><circle r="36" fill="#378579"/><circle cy="-10" r="30" fill="#499d71"/><circle cx="-13" cy="-19" r="9" fill="#89c676"/></g>`).join('')}
    <g class="arc-heart"><path d="M320 71C220 19 295-14 320 21C348-15 413 23 320 71" fill="#fa5f79" stroke="#ffecb3" stroke-width="5"/>
      <path d="M291 29q4-9 12-7" stroke="white" stroke-width="6" fill="none" stroke-linecap="round"/>
    </g>
    <rect x="244" y="71" width="152" height="63" rx="16" fill="#f7ba58" stroke="#834f41" stroke-width="4"/>
    <rect x="234" y="65" width="172" height="21" rx="8" fill="#ffda79"/><rect x="279" y="72" width="82" height="8" rx="4" fill="#714444"/>
    <path d="M298 103v7m44-7v7" stroke="#442840" stroke-width="8" stroke-linecap="round"/><path d="M312 111q8 10 16 0" stroke="#79353b" stroke-width="4" fill="none"/>
    ${range(12,i=>`<circle cx="${i*40+(i>5?180:12)}" cy="${104+i*11%24}" r="5" fill="${i%2?'#fff4c5':'#ffa39e'}"/>`)}
  `)
}
export const scenes={rails,kitchen,candy,sort}
let audio,quiet=false
function audioOn(){
  const Audio=window.AudioContext||window.webkitAudioContext
  if(!Audio||quiet) return
  try {
    audio??=new Audio()
    if(audio.state==='suspended') void audio.resume().catch(()=>{})
  } catch { /* Gameplay is also fully visual. */ }
}
export function cue(notes) {
  audioOn()
  if(quiet||!audio||audio.state!=='running') return
  notes.forEach((hz,i)=>{
    const tone=audio.createOscillator(),volume=audio.createGain(),t=audio.currentTime+i*.078
    tone.frequency.value=hz
    volume.gain.setValueAtTime(.001,t)
    volume.gain.exponentialRampToValueAtTime(.085,t+.009)
    volume.gain.exponentialRampToValueAtTime(.001,t+.21)
    tone.connect(volume).connect(audio.destination)
    tone.start(t)
    tone.stop(t+.22)
  })
}
export function prepareScene(panel,kind) {
  panel.querySelector('.arcade-scene')?.remove()
  panel.classList.toggle('illustrated',Object.hasOwn(scenes,kind))
  if(!Object.hasOwn(scenes,kind)) return
  const scene=document.createElement('div')
  scene.className='arcade-scene'
  scene.innerHTML=scenes[kind]()+'<button type="button" class="scene-sound"></button><div class="scene-track"><i></i></div>'
  panel.querySelector('.market-game-score').after(scene)
  const sound=scene.querySelector('button')
  const update=()=>{
    sound.setAttribute('aria-label',quiet?'打开音效':'关闭音效')
    sound.setAttribute('aria-pressed',String(!quiet))
    sound.innerHTML='<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M3 9H7L13 4V20L7 15H3Z"/><path d="'+(quiet?'M16 9 22 15M16 15 22 9':'M16 8Q20 12 16 16M19 5Q26 12 19 19')+'"/></svg>'
  }
  sound.onclick=()=>{quiet=!quiet;update();if(!quiet)cue([523,784])}
  update()
  scene.addEventListener('pointerdown',audioOn,{once:true})
}
export function meter(host,fraction) {
  const scene=host.closest('.market-game')?.querySelector('.arcade-scene')
  if(!scene) return
  scene.style.setProperty('--advance',Math.min(1,fraction))
  scene.classList.toggle('finished',fraction>=1)
}
export function celebrate(panel) {
  if(!panel.classList.contains('illustrated'))return
  cue([523,659,784,1046])
  if(matchMedia('(prefers-reduced-motion: reduce)').matches)return
  const scene=panel.querySelector('.arcade-scene')
  for(let i=0;i<26;i++){
    const dot=document.createElement('i')
    dot.className='arcade-spark'
    dot.style.left=(8+Math.random()*84)+'%'
    dot.style.background=['#ffdf7f','#fbaaba','#a3fff0','#f8faea'][i%4]
    scene.append(dot)
    dot.animate([{transform:'translateY(0) rotate(0)'},{transform:'translateY(-100px) rotate(270deg)',offset:.5},{transform:'translateY(30px) rotate(580deg)'}],
      {delay:i*18,duration:1050}).onfinish=()=>dot.remove()
  }
}
const materials=[
  '<rect x="10" y="6" width="20" height="28" rx="4" fill="#e84854"/><ellipse cx="20" cy="6" rx="10" ry="3" fill="#fff"/><path d="M10 26Q28 24 30 13" stroke="#fff3ba" stroke-width="5"/>',
  '<path d="M7 5H33V31Q33 35 28 35H9Q5 35 5 30V14H8" fill="#fffbe8"/><path d="M12 11h16m-16 6h16m-16 6h7m-7 5h7" stroke-width="3"/><path d="M22 21h7v9h-7z" fill="#5786b7"/>',
  '<path d="M15 6h10v5l6 7v15q0 4-5 4H14q-5 0-5-4V18l6-7Z" fill="#fff4f6"/><rect x="12" y="3" width="16" height="6" rx="2" fill="#e95b84"/><path d="M11 19h18v11H11Z" fill="#fc77a8"/>',
  '<path d="M5 11 20 4 35 11V29L20 37 5 29Z" fill="#f6ba65"/><path d="M5 11 20 19 35 11M20 19V37M13 8 28 15V22" fill="none"/>',
  '<path d="M16 5h8v10l6 6v14H10V21l6-6Z" fill="#258961"/><path d="M11 23H29V31H11Z" fill="#fff0af"/><path d="M14 4h12" stroke-width="5"/>',
  '<path d="M16 7V3H24V7" fill="#d7effb"/><rect x="10" y="7" width="20" height="29" rx="4" fill="#53667c"/><path d="M10 17H30V11Q30 7 26 7H14Q10 7 10 11Z" fill="#fdcb47"/><path d="M22 18 14 27H20L18 33 27 24H21Z" fill="#fff2a1" stroke="none"/>',
  '<path d="M11 5H26V20L35 27Q38 34 30 36H23L11 27Z" fill="#7263d7"/><path d="M12 11H25M12 17H25M26 35 35 28" stroke="#fff6c3" stroke-width="4"/>'
]
export function material(item) {
  return `<svg viewBox="0 0 40 40" aria-hidden="true">${materials[item]}</svg>`
}
