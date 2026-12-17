// Four island instruments. Pitch, silhouette, number and color all identify a note.
const bells=[
  {name:'枝芽',pitch:392,light:'#dcffa0',color:'#69e2a3',dark:'#278579',
    crown:'<path fill="#60d888" d="M97 46Q63 49 64 20Q97 17 97 46M96 39Q91 9 129 8Q129 39 96 39"/><path d="M96 46 77 30M96 44 116 20" fill="none" stroke="#277867" stroke-width="4" stroke-linecap="round"/>'},
  {name:'露滴',pitch:493.88,light:'#c5fcff',color:'#63cdff',dark:'#4367c8',
    crown:'<path fill="#8ce8ff" d="M73 41Q91 31 99 7Q115 20 119 49Z"/><path fill="#fff" d="M87 35Q96 29 99 17L100 27Z"/><g fill="#9efaff"><circle cx="135" cy="25" r="6"/><circle cx="145" cy="13" r="3"/></g>'},
  {name:'月光',pitch:587.33,light:'#fff6be',color:'#ffc65c',dark:'#c66d48',
    crown:'<path fill="#fff5bb" d="M99 5A20 20 0 1 0 121 28Q92 33 99 5Z"/><path fill="#ffdb73" d="m115 1 3 8 8 3-8 3-3 8-3-8-8-3 8-3Z"/>'},
  {name:'流云',pitch:783.99,light:'#fff1ff',color:'#d5a4ff',dark:'#8056c1',
    crown:'<path fill="#f8e6ff" d="M73 46C43 38 64 15 76 26C77 1 118 2 117 27C138 13 148 47 120 47Z"/><path fill="none" stroke="#d4b1f3" stroke-width="3" d="M85 29C91 37 106 27 98 21Q95 19 93 22"/>'},
]
function island({light,color,dark,crown},i) {
  const key='echo-'+i
  const fins=[
    'M68 57Q47 31 37 42Q39 73 68 75',
    'M63 54Q45 41 30 55L42 64 33 74Q48 83 65 75',
    'M73 54Q41 17 52 8Q75 0 85 51',
    'M66 59C31 34 24 68 38 73Q38 89 61 79',
  ]
  const fin=side=>`<path transform="${side?'translate(192 0) scale(-1 1)':''}" d="${fins[i]}" fill="${color}" stroke="${light}" stroke-width="3"/>`
  return `<svg viewBox="0 0 192 158" aria-hidden="true">
    <defs>
      <radialGradient id="${key}" cx=".43" cy=".24" r=".8">
        <stop stop-color="${light}"/><stop offset=".7" stop-color="${color}"/><stop offset="1" stop-color="${dark}"/>
      </radialGradient>
      <linearGradient id="${key}-rock" x2="0" y2="1">
        <stop stop-color="${dark}"/><stop offset="1" stop-color="#233455"/>
      </linearGradient>
    </defs>
    <g class="echo-land">
      <path fill="url(#${key}-rock)" d="m16 102 22 27 27 4 16 21 21-15 27 7 12-21 20-3 15-22Z"/>
      <path fill="#1e385e" opacity=".65" d="m28 109 37 24-9-23 25 44 14-37 34 29 12-21 28-18Z"/>
      <path fill="${color}" opacity=".65" d="M43 110 60 116 52 142ZM128 110 137 116 122 153ZM154 111 164 108 153 128Z"/>
      <ellipse cx="96" cy="102" rx="80" ry="21" fill="${dark}"/>
      <ellipse cx="96" cy="97" rx="81" ry="20" fill="${color}" stroke="${light}" stroke-width="3"/>
      <ellipse cx="96" cy="98" rx="59" ry="13" fill="${light}" opacity=".8"/>
      <path fill="${dark}" d="M20 100 9 75 26 84 30 61 43 92 34 101M151 100 160 68 165 81 180 74 177 95Z"/>
      <path fill="${light}" d="M26 84 30 61 34 86 24 93ZM164 84 180 74 166 93ZM140 102 149 83 152 97Z"/>
      <ellipse cx="96" cy="99" rx="33" ry="6" fill="${dark}" opacity=".5"/>
    </g>
    <g class="echo-sprite">
      ${fin(false)}${fin(true)}
      <path fill="url(#${key})" stroke="${light}" stroke-width="2.4" d="M54 74Q55 33 96 32Q136 33 138 74Q138 100 96 100Q54 100 54 74"/>
      ${crown}
      <ellipse cx="96" cy="73" rx="33" ry="21" fill="#fff9e9"/>
      <g fill="#ff8b96"><ellipse cx="73" cy="79" rx="6" ry="3"/><ellipse cx="119" cy="79" rx="6" ry="3"/></g>
      <g class="echo-eyes" fill="#273455">
        <ellipse cx="80" cy="70" rx="4.4" ry="6.3"/><ellipse cx="112" cy="70" rx="4.4" ry="6.3"/>
        <g fill="white"><circle cx="79" cy="68" r="1.6"/><circle cx="111" cy="68" r="1.6"/></g>
      </g>
      <path class="echo-smile" d="M90 77Q96 84 102 77" fill="none" stroke="#5e3a4b" stroke-width="2.6" stroke-linecap="round"/>
      <ellipse class="echo-sing" cx="96" cy="79" rx="6" ry="7" fill="#b04e6a"/>
      <path fill="#fff6ad" stroke="#e8a344" stroke-width="1" d="M96 88 100 95 108 96 102 102 104 110 96 106 88 110 90 102 84 96 92 95Z"/>
    </g>
    <g class="echo-rays" fill="${light}">
      <path d="m29 16 4 12 11 3-11 4-4 12-4-12-11-4 11-3ZM159 32l4 9 9 3-9 3-4 10-3-10-9-3 9-3Z"/>
      <path d="M147 4v18a6 5 0 1 1-3-4V4l19-4v6Z"/>
    </g>
  </svg>`
}

// Unlock audio on a real gesture, before the server responds to a new-round request.
let audio,master,muted=false
export function wakeChimes() {
  const Audio=window.AudioContext||window.webkitAudioContext
  if(!Audio||muted) return
  try {
    if(!audio) {
      audio=new Audio()
      master=audio.createGain()
      master.gain.value=.55
      master.connect(audio.destination)
    }
    if(audio.state!=='running') void audio.resume().catch(()=>{})
  } catch { /* The light cues also support silent play. */ }
}
function chime(index,delay=0,volume=1) {
  if(!master||muted||audio.state!=='running') return
  const start=audio.currentTime+delay, pitch=bells[index].pitch
  // Keep the root pitch clear, vary the overtone and decay for each sprite.
  const [overtone,decay]=[[2,.44],[3.01,.57],[2.01,.82],[4,.66]][index]
  for(const [ratio,level,length] of [[1,.3,decay],[overtone,.085,decay*.65],[3.01,.04,.22],[4.2,.016,.08]]) {
    const source=audio.createOscillator(), envelope=audio.createGain()
    source.frequency.value=pitch*ratio
    envelope.gain.setValueAtTime(.0001,start)
    envelope.gain.exponentialRampToValueAtTime(level*volume,start+.012)
    envelope.gain.exponentialRampToValueAtTime(.0001,start+length)
    source.connect(envelope).connect(master)
    source.start(start)
    source.stop(start+length+.02)
  }
}
const wait=ms=>new Promise(resolve=>setTimeout(resolve,ms))
const reduced=matchMedia('(prefers-reduced-motion: reduce)')
const shieldSize=5

export function echo(host,layout,restored,save,win,signal,preview) {
  const practice=!layout
  // Some older challenges stored the notes in reverse. Use one source for cues and scoring.
  const phrases=layout?.stages.map(stage=>stage.reverse?[...stage.notes].reverse():stage.notes)??[]
  const prior=Array.isArray(restored)?restored:restored?.answers
  const answers=[]
  if(Array.isArray(prior)) for(const row of prior) {
    const phrase=phrases[answers.length]
    if(!phrase||!Array.isArray(row)||row.length!==phrase.length||row.some((v,i)=>v!==phrase[i])) break
    answers.push(row)
  }
  const current=()=>phrases[answers.length]
  const counter=(key,cap=999)=>Number.isInteger(restored?.[key])?Math.max(0,Math.min(cap,restored[key])):0
  let streak=counter('streak'),best=counter('best'),charge=counter('charge',shieldSize)
  let frontier=counter('frontier',current()?.length??0), misses=counter('misses')
  let phase=practice?'practice':'ready', generation=0, input=[],lastPad=null
  const tune=[], times=[]
  const persist=()=>save({answers,charge,streak,best,frontier,misses})
  host.innerHTML=`<section class="echo-garden" aria-label="云岛演奏区">
    <div class="echo-hud">
      <span class="echo-phase" data-echo-progress></span>
      <span class="echo-message" data-echo-message role="status"></span>
      <button class="echo-sound" type="button" data-echo-sound>
        <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M3 9H7L13 4V20L7 15H3Z"/><path class="sound-on" d="M16 8Q20 12 16 16M19 5Q26 12 19 19"/><path class="sound-off" d="M16 9 22 15M16 15 22 9"/></svg>
      </button>
    </div>
    <div class="echo-field">
      <div class="echo-travel" aria-hidden="true"><i></i></div>
      <div class="echo-pads">${bells.map((bell,i)=>`<button type="button" style="--tone:${bell.light};--glow:${bell.color}" data-tone="${i}" aria-label="${bell.name}，键盘 ${i+1}">
        ${island(bell,i)}<span><kbd>${i+1}</kbd>${bell.name}</span>
      </button>`).join('')}</div>
      <div class="echo-notes" aria-hidden="true"></div>
    </div>
    <div class="echo-dock">
      ${practice?'<span class="echo-free">试音不计次</span><button type="button" class="echo-erase" disabled>清空</button>':`<span class="echo-chain">连击 <strong>0</strong></span>
      <span class="echo-shield"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 2 21 6V11Q21 18 12 22Q3 18 3 11V6Z"/><path d="M8 11 11 14 16 9"/></svg>
      <span><b>护盾</b><span class="echo-charge">${'<i></i>'.repeat(shieldSize)}</span></span></span>`}
      <button type="button" class="echo-listen" data-echo-listen></button>
    </div>
    <small class="echo-tip"></small>
  </section>`
  const el=selector=>host.querySelector(selector)
  const garden=el('.echo-garden'), pads=[...garden.querySelectorAll('[data-tone]')]
  const listen=el('[data-echo-listen]'), sound=el('[data-echo-sound]'), track=el('.echo-travel i')
  const status=el('[data-echo-message]'), label=el('[data-echo-progress]'), tip=el('.echo-tip')
  const shield=el('.echo-shield'), notes=el('.echo-notes'), erase=el('.echo-erase')
  const alive=token=>!signal.aborted&&token===generation
  const canPlay=()=>phase==='practice'||phase==='answer'
  function setPhase(next,title,message) {
    garden.dataset.phase=phase=next
    label.textContent=title
    status.textContent=message
    pads.forEach(p=>p.disabled=!canPlay())
    listen.disabled=practice?(!tune.length||phase!=='practice'):!['ready','answer'].includes(phase)
    if(erase) erase.disabled=listen.disabled
    listen.textContent=practice?(phase==='listen'?'回放中':'回放创作'):
      phase==='answer'?'重听本轮':phase==='ready'?'聆听回声':phase==='done'?'已完成':phase==='listen'?'聆听中':'请稍候'
    tip.textContent=practice?'点精灵或按 1–4，自由演奏并回放最近 12 个音。':
      phase==='done'?`最高连击 ${best} · ${misses?'云岛乐章已完成':'完美演奏，全程没有错音！'}`:
      preview&&current()?`试玩 · 本轮 ${current().length} 声`:'连续接对 5 个新音可获得护盾，抵消一次失误。'
    update()
  }
  function update() {
    if(practice) return
    track.style.width=100*answers.length/phrases.length+'%'
    el('.echo-chain strong').textContent=String(streak)
    shield.classList.toggle('charged',charge===shieldSize)
    shield.querySelector('b').textContent=charge===shieldSize?'护盾就绪':'护盾'
    shield.querySelectorAll('i').forEach((pip,i)=>pip.classList.toggle('filled',i<charge))
  }
  function soundState() {
    sound.setAttribute('aria-label',muted?'打开音效':'关闭音效')
    sound.setAttribute('aria-pressed',String(!muted))
  }
  soundState()
  sound.addEventListener('click',()=>{
    muted=!muted
    wakeChimes()
    if(master) master.gain.setTargetAtTime(muted?0:.55,audio.currentTime,.01)
    soundState()
  },{signal})
  function flash(index,wrong=false) {
    const pad=pads[index]
    lastPad?.classList.remove('is-lit','is-wrong')
    lastPad=pad
    pad.classList.add(wrong?'is-wrong':'is-lit')
    if(!wrong) chime(index)
    if(!reduced.matches) {
      const frames=wrong?['translateX(-5px)','translateX(5px)','translateX(-3px)','none']:
        ['translateY(0) scale(1)','translateY(-6px) scale(1.1)','translateY(0) scale(1)']
      pad.querySelector('svg').animate(frames.map(transform=>({transform})),{duration:260,easing:'ease-out'})
    }
  }
  function clearLight() {
    lastPad?.classList.remove('is-lit','is-wrong')
    lastPad=null
  }
  let fade
  function hit(index,wrong=false) {
    clearTimeout(fade)
    flash(index,wrong)
    fade=setTimeout(clearLight,230)
  }
  function showNotes(row) {
    notes.replaceChildren(...row.map(index=>{
      const dot=document.createElement('i')
      dot.style.setProperty('--tone',bells[index].color)
      dot.textContent=String(index+1)
      return dot
    }))
  }
  async function play() {
    const row=practice?tune:current()
    if(signal.aborted||!row?.length||document.hidden) return
    const token=++generation
    clearTimeout(fade)
    clearLight()
    input=[]
    showNotes([])
    setPhase('listen',practice?'回放':'聆听',practice?'听听你的旋律':'记住精灵亮起的顺序')
    await wait(380)
    for(const [step,index] of row.entries()) {
      if(!alive(token)) return
      const interval=practice&&step+1<times.length?Math.max(70,Math.min(2000,times[step+1]-times[step])):510
      const lit=Math.min(365,interval*.72)
      flash(index)
      await wait(lit)
      if(!alive(token)) return
      clearLight()
      await wait(interval-lit)
    }
    if(!alive(token)) return
    if(practice) {
      showNotes(tune)
      setPhase('practice','试音','继续敲一段新旋律吧')
    } else setPhase('answer','回应','轮到你了，照刚才的顺序敲')
  }
  function finish() {
    setPhase('done',misses?'通关':'完美','所有云岛都醒来了！')
    if(!reduced.matches) garden.classList.add('echo-finale')
    win(answers)
  }
  async function miss(index) {
    const token=++generation
    misses++
    streak=0
    const guarded=charge===shieldSize
    charge=0
    persist()
    hit(index,true)
    if(!guarded) {
      setPhase('retry','错音','再听一遍，接着挑战这一段')
      await wait(1100)
      if(alive(token)) void play()
      return
    }
    setPhase('guard','护盾','之前的音已保留，看下一音')
    await wait(750)
    if(!alive(token)) return
    flash(current()[input.length])
    await wait(520)
    if(!alive(token)) return
    clearLight()
    setPhase('answer','继续','从刚才提示的音开始敲')
  }
  async function reply(index) {
    if(!canPlay()||document.hidden||signal.aborted||host.inert) return
    wakeChimes()
    if(practice) {
      hit(index)
      if(tune.length===12) { tune.shift(); times.shift() }
      tune.push(index)
      times.push(performance.now())
      showNotes(tune)
      erase.disabled=listen.disabled=false
      status.textContent=bells[index].name+' · '+['咚','叮','玲','啾'][index]
      return
    }
    const row=current()
    if(index!==row[input.length]) return miss(index)
    hit(index)
    input.push(index)
    showNotes(input)
    // A replay must not let the same prefix earn another shield.
    if(input.length>frontier) {
      frontier=input.length
      streak++
      best=Math.max(streak,best)
      charge=Math.min(shieldSize,charge+1)
    }
    update()
    if(input.length<row.length) {
      persist()
      status.textContent=charge===shieldSize?'护盾就绪，放心继续！':streak>=3?'节奏很棒，继续！':'对上了，继续敲'
      return
    }
    answers.push(input)
    frontier=0
    persist()
    const token=++generation
    setPhase('clear','合奏',current()?'接上了！准备听下一段':'最后一段也接上了！')
    if(!reduced.matches) pads.forEach((pad,i)=>pad.animate(
      [{transform:'translateY(0)'},{transform:'translateY(-7px)'},{transform:'translateY(0)'}],
      {duration:390,delay:100+i*80}))
    if(!current()) {
      bells.forEach((_,i)=>chime(i,.16+i*.105,.55))
      await wait(850)
      if(alive(token)) finish()
    } else {
      await wait(1150)
      if(alive(token)) void play()
    }
  }
  listen.addEventListener('click',()=>{wakeChimes();void play()},{signal})
  erase?.addEventListener('click',()=>{
    tune.length=times.length=0
    showNotes(tune)
    setPhase('practice','试音','点精灵，弹一段自己的旋律')
  },{signal})
  pads.forEach((pad,i)=>pad.addEventListener('click',()=>void reply(i),{signal}))
  document.addEventListener('keydown',event=>{
    if(event.altKey||event.ctrlKey||event.metaKey||event.repeat||!canPlay()) return
    if(!/^[1-4]$/.test(event.key)) return
    event.preventDefault()
    void reply(Number(event.key)-1)
  },{signal})
  function pause() {
    if(!['listen','clear','retry','guard'].includes(phase)) return
    if(!practice&&!current()) return // Allow the final claim to settle.
    generation++
    clearLight()
    showNotes(practice?tune:[])
    if(practice) setPhase('practice','试音','可以重新回放你的旋律')
    else setPhase('ready','暂停','点聆听回声，重新听本段')
  }
  document.addEventListener('visibilitychange',()=>{if(document.hidden) pause()},{signal})
  signal.addEventListener('abort',()=>{
    generation++
    clearTimeout(fade)
    clearLight()
  },{once:true})
  if(practice) setPhase('practice','试音','点精灵，弹一段自己的旋律')
  else if(!current()) queueMicrotask(()=>{if(!signal.aborted) finish()})
  else setPhase('ready','准备',answers.length?'接着上次的乐章继续吧':'听一段，再按相同顺序敲响')
  return play
}
