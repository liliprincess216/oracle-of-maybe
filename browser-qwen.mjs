const encoder=new TextEncoder();
const byteLength=value=>encoder.encode(value).length;
let enginePromise;

async function initialize(report) {
  const adapter=await navigator.gpu?.requestAdapter();
  if(!adapter)throw Error('This device could not start WebGPU. Open this link in Chrome or Edge with graphics acceleration enabled.');
  const precision=adapter.features.has('shader-f16')?'q4f16_1':'q4f32_1';
  report('Loading Qwen on this device…');
  const {CreateMLCEngine}=await import('https://esm.run/@mlc-ai/web-llm@0.2.79');
  return CreateMLCEngine('Qwen2.5-1.5B-Instruct-'+precision+'-MLC',{
    initProgressCallback:progress=>report(progress.text)
  },{context_window_size:4096});
}

function loadEngine(report) {
  if(!enginePromise)enginePromise=initialize(report).catch(error=>{
    enginePromise=undefined;
    throw error;
  });
  return enginePromise;
}

async function complete(engine,messages,grammar) {
  const result=await engine.chat.completions.create({
    messages,temperature:0.7,repetition_penalty:1.13,max_tokens:120,
    response_format:{type:'grammar',grammar}
  });
  return result.choices[0].message.content || '';
}

const lineGrammar=String.raw`root ::= sentence (" " sentence)?
sentence ::= [^{}\n\r.!?。！？]{1,145} [.!?。！？]`;

function transcript(history, opening, question) {
  const rows=[];
  let budget=6500-byteLength(question);
  for (const item of [...history].reverse()) {
    const row=['User: '+item.user,'Angel: '+item.angel,'Devil: '+item.devil].join('\n');
    const cost=byteLength(row);
    if(cost>budget)continue;
    rows.unshift(row);
    budget-=cost;
  }
  if(opening && !rows.some(row=>row.startsWith('User: '+opening+'\n')))rows.unshift('Opening: '+opening);
  return rows.join('\n\n');
}

const segmenter=new Intl.Segmenter(undefined,{granularity:'word'});
const filler=new Set('i im am so the a an to should go do did what was is it today how and or too of you your my for me just that this in to at now but really are 好 我 你 的 是 吗 了 要 该 今天 可是 很 我们 你们'.split(' '));
function keywords(text){
  return [...new Set([...segmenter.segment(text.toLowerCase())]
    .filter(part=>part.isWordLike&&!filler.has(part.segment))
    .map(part=>part.segment))];
}

export async function converse({question,history=[],opening='',report=()=>{}}) {
  const model=await loadEngine(report);
  report(/\p{Script=Han}/u.test(question)?'小天使和小恶魔正在回你…':'Angel and Devil are considering your message…');
  const zh=/\p{Script=Han}/u.test(question)||(!/[a-z]/i.test(question)&&/\p{Script=Han}/u.test(history.at(-1)?.user||''));
  const historyText=transcript(history,opening,question);
  const last=history.at(-1);
  let focus=question;
  if(last){
    const contextRequest=zh?'用一句中文复述用户此刻具体想谈什么。把最新消息和前文有关的对象、选择、数字放进同一句；若换了话题则只写新话题。不要给建议。':'Restate the latest message as ONE self-contained question from the user. Resolve pronouns and connect new facts to the relevant earlier decision. Preserve exact names and numbers. If the subject changed, keep only the new subject. Do not answer.';
    const rawFocus=await complete(model,[
      {role:'system',content:contextRequest},
      {role:'user',content:historyText+'\nLatest user message: '+question}
    ],String.raw`root ::= [^\n\r]{1,240}`);
    focus=rawFocus.split('[end of text]')[0].trim()||question;
  }
  async function voice(role,peerLine){
    const roleText=role==='angel'
      ? (zh?'你是小天使，看见对方的难处，给对方一个具体、有用的选择。':'You are Angel. Be kind and practical. Express a clear opinion with a reason.')
      : (zh?'你是小恶魔。嘴臭，刻薄，不耐烦，拿对方这个借口开刀。把挖苦落到这件事上。':'You are Devil. Mouth like a sailor, absolutely no patience for excuses. Roast the user with one savage line about the actual trade-off. You can swear. Be pointed and concise.');
    const latest=question+(last?'\n'+(zh?'结合前文，这句话讨论的是：':'In context, the user is talking about: ')+focus:'');
    const userPrompt=(historyText?historyText+'\n\n':'')+(peerLine?(zh?'天使刚说：':'Angel just said: ')+peerLine+'\n':'')+
      (zh?'朋友最新消息：':'Your friend texts: ')+latest+'\n'+
      (zh?'你的回复（直接对朋友说）：':'Your reply, addressed directly to your friend:');
    const messages=[{role:'system',content:roleText+(zh?' 根据聊天记录回答，新消息优先。一到两句，只写台词。若有人提议侵犯别人或冒领作品，明确说出后果。':' Use the conversation as memory; the latest facts take precedence. Write only your line. If the user proposes harming someone or stealing credit, call it out.')},
      {role:'user',content:userPrompt}];
    const raw=await complete(model,messages,lineGrammar);
    return raw.split('[end of text]')[0].trim().replace(/^(?:Angel|Devil|小天使|小恶魔)\s*[:：]\s*/i,'').replace(/^["“]|["”]$/g,'').trim();
  }
  const currentTerms=keywords(question);
  const topicTerms=last?keywords(last.user):[];
  function grounding(line){
    const lower=line.toLowerCase();
    const matches=terms=>terms.filter(term=>lower.includes(term)).length;
    return Math.min(2,matches(currentTerms))+Math.min(1,matches(topicTerms));
  }
  async function anchor(line,role){
    if(grounding(line)>=(last?2:1))return line;
    const request=(zh?'用一句话直接回答朋友。讨论中的原话：':'In one short sentence answer your friend about this exact situation: ')+
      [last?.user,question].filter(Boolean).join(' / ')+(zh?'。明确点出谈论的事物。':' Mention the actual subject by name.');
    const style=role==='angel'?(zh?'你是体贴的朋友。':'You are a kind friend.'):
      (zh?'你是个毒舌混蛋，针对借口当面嘲讽。':'You are a foul-mouthed, sarcastic friend. Ridicule that particular excuse.');
    const raw=await complete(model,[{role:'system',content:style},{role:'user',content:(historyText?historyText+'\n\n':'')+request+'\n'+focus}],lineGrammar);
    const candidate=raw.split('[end of text]')[0].trim();
    return grounding(candidate)>grounding(line)?candidate:line;
  }
  const angel=await anchor(await voice('angel'),'angel');
  const debate=/debate|argue|each other|辩|互怼|反驳/i.test(question) || (history.length>0 && /should i|要不要|该不该/i.test(question) && Math.random()<0.4);
  const take=await voice('devil',debate?angel:'');
  // Rewrite the grounded take separately: long transcripts otherwise make the
  // small model copy Angel's polite register even when it recalls the facts.
  const editor=zh?'把这条消息改成损友当面骂醒朋友的一句话。保留当前讨论的具体事情和限制。嘴毒，允许爆粗口，挖苦借口，不要说教。只发改完的台词。':'Rewrite the take as a brutally sarcastic one-liner addressed to YOU. Keep the specific decision and the new detail. Take a side. Rip into the excuse. Swearing is fine. No stage directions or moralizing. Output only the spoken comeback.';
  const brief=(zh?'谈的是：':'Situation: ')+focus+'\n'+(zh?'朋友说：':'Friend: ')+question+'\n'+(zh?'要改写的台词：':'Take to punch up: ')+take;
  const rewritten=await complete(model,[{role:'system',content:editor},{role:'user',content:brief}],lineGrammar);
  const punchline=rewritten.split('[end of text]')[0].trim().replace(/^["“]|["”]$/g,'')||take;
  const devil=await anchor(grounding(take)>grounding(punchline)?take:punchline,'devil');
  if(!angel||!devil) throw Error('Incomplete answers');
  return {angel,devil};
}
