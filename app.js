const $=id=>document.getElementById(id);
const storageKey='oracle.angel-devil.thread.v1';
let turns=[];
let pending=false;

function validTurn(item){
  return item&&['user','angel','devil'].every(key=>typeof item[key]==='string'&&item[key].trim());
}
try{
  const stored=JSON.parse(sessionStorage.getItem(storageKey)||'[]');
  if(Array.isArray(stored)&&stored.every(validTurn))turns=stored;
}catch{}
function save(){
  try{sessionStorage.setItem(storageKey,JSON.stringify(turns));}catch{}
}
function element(tag,cls,text){
  const node=document.createElement(tag);
  node.className=cls;
  node.textContent=text;
  return node;
}
function speech(role,name,reply){
  const speaker=document.createElement('article');
  speaker.className='speaker '+role;
  const svgNS='http://www.w3.org/2000/svg';
  const figure=document.createElementNS(svgNS,'svg');
  figure.setAttribute('class','figure');
  figure.setAttribute('aria-hidden','true');
  figure.setAttribute('focusable','false');
  const drawing=document.createElementNS(svgNS,'use');
  drawing.setAttribute('href','#figure-'+role);
  figure.append(drawing);
  const bubble=document.createElement('div');
  bubble.className='card';
  bubble.append(element('h3','label',name));
  if(reply)bubble.append(element('p','reply',reply));
  speaker.append(figure,bubble);
  return speaker;
}
function renderTurn(turn){
  const section=document.createElement('section');
  section.className='turn';
  section.append(element('h2','prompt',turn.user));
  const pair=document.createElement('div');
  pair.className='pair';
  const chinese=/[\u3400-\u9fff]/u.test(turn.user+turn.angel);
  for(const role of ['angel','devil']){
    const name=role==='angel'?(chinese?'Angel · 小天使':'Angel'):(chinese?'Devil · 小恶魔':'Devil');
    pair.append(speech(role,name,turn[role]));
  }
  section.append(pair);
  $('thread').append(section);
  return section;
}
function update(){
  $('preview').hidden=turns.length>0;
  $('question').placeholder=turns.length?'Reply to them…':'What’s on your mind?';
  $('send').firstChild.textContent=pending?'Thinking… ':turns.length?'Reply to both ':'Ask both ';
  $('send').disabled=pending;
  $('fresh').disabled=pending;
  $('question').readOnly=pending;
  $('composer').setAttribute('aria-busy',String(pending));
}
// Keep the complete transcript in the tab. For long chats, retrieve earlier
// exchanges by their actual words as well as sending the opening and recent turns.
function recall(question){
  if(turns.length<=10)return turns;
  const segmenter=new Intl.Segmenter(undefined,{granularity:'word'});
  const stop=new Set(['the','and','this','that','what','was','you','did','for','said','with','how','are','我的','这个','那个','我们','你们','刚才']);
  const terms=text=>new Set([...segmenter.segment(text.toLowerCase())]
    .filter(part=>part.isWordLike && !stop.has(part.segment))
    .map(part=>part.segment));
  const query=terms(question);
  const older=turns.slice(1,-5).map((row,index)=>{
    const words=terms([row.user,row.angel,row.devil].join(' '));
    const score=[...query].filter(word=>words.has(word)).length;
    return {row,index,score};
  }).sort((a,b)=>b.score-a.score||b.index-a.index).slice(0,4).sort((a,b)=>a.index-b.index);
  return [turns[0],...older.map(hit=>hit.row),...turns.slice(-5)];
}
async function submit(e){
  e.preventDefault();
  const question=$('question').value.trim();
  if(!question||pending)return;
  if(location.protocol==='file:'){
    $('status').textContent='Open Open-Angel-Devil.command to talk to the Qwen model on this Mac.';return;
  }
  pending=true;
  update();
  $('status').textContent=/[\u3400-\u9fff]/u.test(question)?'小天使和小恶魔正在想怎么回你…':'Angel and Devil are considering your message…';
  try{
    const {converse}=await import('./browser-qwen.mjs?v=2');
    const data=await converse({
      question, opening:turns[0]?.user||'', history:recall(question),
      report:message=>{$('status').textContent=message;}
    });
    const turn={user:question,angel:data.angel,devil:data.devil};
    if(!validTurn(turn))throw Error('The pair was incomplete. Send your message again.');
    turns.push(turn);save();
    const section=renderTurn(turn);
    $('question').value='';
    $('status').textContent='';
    requestAnimationFrame(()=>section.scrollIntoView({block:'start',behavior:'instant'}));
  }catch(error){
    $('status').textContent=error.message;
  }finally{pending=false;update();}
}
$('composer').addEventListener('submit',submit);
$('question').addEventListener('keydown',event=>{
  if((event.metaKey||event.ctrlKey)&&event.key==='Enter'&&!event.isComposing){
    event.preventDefault();$('composer').requestSubmit();
  }
});
$('fresh').addEventListener('click',()=>{
  if(pending)return;
  turns=[];save();$('thread').replaceChildren();
  $('question').value='';$('status').textContent='';update();$('question').focus();
});
$('preview').append(speech('angel','Angel'),speech('devil','Devil'));
turns.forEach(renderTurn);update();
