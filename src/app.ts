import { createAgentRouter } from '@flue/runtime/routing';
import { Hono } from 'hono';
import { CloudPi } from './agents/cloud-pi';

type Env = { Bindings: { API_AUTH_TOKEN: string } };
const app = new Hono<Env>();

app.get('/', (c) => c.html(`<!doctype html>
<html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>Cloud Pi</title><style>
:root{color-scheme:dark;font-family:ui-sans-serif,system-ui,sans-serif;background:#0b1020;color:#e7edf9}*{box-sizing:border-box}body{margin:0}.app{height:100vh;display:grid;grid-template-columns:280px 1fr}.sidebar{background:#111933;border-right:1px solid #273252;padding:18px;display:flex;flex-direction:column;gap:14px}.brand{font-size:20px;font-weight:750}.muted{color:#9caccc;font-size:13px;line-height:1.4}.token{width:100%;padding:10px;border:1px solid #354466;border-radius:8px;background:#0b1020;color:inherit}.row{display:flex;gap:8px}.button{border:0;border-radius:8px;padding:10px 12px;background:#5374ff;color:white;font-weight:650;cursor:pointer}.button.secondary{background:#253250}.chats{overflow:auto;display:flex;flex-direction:column;gap:6px}.chat{display:flex;width:100%;border:0;border-radius:8px;padding:10px;background:transparent;color:inherit;text-align:left;cursor:pointer}.chat:hover,.chat.active{background:#253250}.chat span{overflow:hidden;text-overflow:ellipsis;white-space:nowrap}.main{display:flex;min-width:0;flex-direction:column}.top{padding:18px 24px;border-bottom:1px solid #273252;font-weight:650}.messages{flex:1;overflow:auto;padding:26px;display:flex;flex-direction:column;gap:14px}.message{max-width:760px;padding:12px 15px;border-radius:12px;white-space:pre-wrap;line-height:1.45}.message.user{align-self:flex-end;background:#3855bf}.message.assistant{align-self:flex-start;background:#192545}.empty{margin:auto;text-align:center;color:#9caccc}.composer{padding:18px 24px;border-top:1px solid #273252;display:flex;gap:10px}.composer textarea{resize:none;min-height:48px;max-height:160px;flex:1;padding:12px;border:1px solid #354466;border-radius:10px;background:#0b1020;color:inherit;font:inherit}.status{min-height:20px;color:#9caccc;font-size:13px;padding:0 24px 8px}@media(max-width:700px){.app{grid-template-columns:1fr}.sidebar{display:none}}
</style></head><body><div class="app"><aside class="sidebar"><div class="brand">Cloud Pi</div><div class="muted">Past chats are indexed in this browser. The actual messages live in Flue’s durable conversations.</div><input id="token" class="token" type="password" placeholder="API access token"><div class="row"><button id="saveToken" class="button secondary">Save token</button><button id="newChat" class="button">New chat</button></div><div id="chats" class="chats"></div></aside><main class="main"><div id="title" class="top">Choose or start a chat</div><section id="messages" class="messages"><div class="empty">Enter your API token, then start a new chat.</div></section><form id="composer" class="composer"><textarea id="prompt" placeholder="Message Cloud Pi…" disabled></textarea><button id="send" class="button" disabled>Send</button></form><div id="status" class="status"></div></main></div>
<script>
const API='/v1/agents/cloud-pi/'; const CHAT_KEY='cloud-pi-chats'; const TOKEN_KEY='cloud-pi-token';
let active=null, chats=JSON.parse(localStorage.getItem(CHAT_KEY)||'[]');
const el=id=>document.getElementById(id); const messages=el('messages'); const status=el('status');
el('token').value=sessionStorage.getItem(TOKEN_KEY)||'';
function saveChats(){localStorage.setItem(CHAT_KEY,JSON.stringify(chats));renderChats()}
function renderChats(){const root=el('chats');root.textContent='';chats.forEach(chat=>{const b=document.createElement('button');b.className='chat'+(chat.id===active?' active':'');const s=document.createElement('span');s.textContent=chat.title;b.append(s);b.onclick=()=>openChat(chat.id);root.append(b)})}
function token(){return sessionStorage.getItem(TOKEN_KEY)||''}
function headers(){return {'authorization':'Bearer '+token(),'content-type':'application/json'}}
function setStatus(text){status.textContent=text}
function makeId(){return crypto.randomUUID()}
function newChat(){const chat={id:makeId(),title:'New chat'};chats.unshift(chat);saveChats();openChat(chat.id);el('prompt').focus()}
function textOf(message){const parts=Array.isArray(message.parts)?message.parts:[];return parts.filter(p=>p.type==='text'||p.type==='reasoning').map(p=>p.text||'').join('').trim()||'[No text response]'}
function renderMessages(history){messages.textContent='';const list=Array.isArray(history.messages)?history.messages:[];if(!list.length){messages.innerHTML='<div class="empty">Send the first message to begin.</div>';return}list.forEach(message=>{if(message.role!=='user'&&message.role!=='assistant')return;const box=document.createElement('div');box.className='message '+message.role;box.textContent=textOf(message);messages.append(box)});messages.scrollTop=messages.scrollHeight}
async function loadHistory(){if(!active)return;setStatus('Loading conversation…');const response=await fetch(API+encodeURIComponent(active)+'?view=history',{headers:headers()});if(!response.ok)throw new Error(await response.text());renderMessages(await response.json());setStatus('')}
async function openChat(id){active=id;const chat=chats.find(c=>c.id===id);el('title').textContent=chat?chat.title:'Cloud Pi';el('prompt').disabled=!token();el('send').disabled=!token();renderChats();try{await loadHistory()}catch(error){messages.innerHTML='<div class="empty">Unable to load this chat. Check the API token.</div>';setStatus(String(error.message||error))}}
async function send(event){event.preventDefault();const body=el('prompt').value.trim();if(!body||!active)return;if(!token()){setStatus('Enter and save the API token first.');return}const chat=chats.find(c=>c.id===active);if(chat&&chat.title==='New chat'){chat.title=body.slice(0,42);saveChats();el('title').textContent=chat.title}el('prompt').value='';el('send').disabled=true;setStatus('Agent work accepted; waiting for its response…');try{const response=await fetch(API+encodeURIComponent(active),{method:'POST',headers:headers(),body:JSON.stringify({kind:'user',body})});if(response.status!==202)throw new Error(await response.text());for(let attempt=0;attempt<20;attempt++){await new Promise(resolve=>setTimeout(resolve,1000));await loadHistory()}setStatus('The agent is still working. Refresh this chat shortly.')}catch(error){setStatus(String(error.message||error))}finally{el('send').disabled=!token()}}
el('saveToken').onclick=()=>{sessionStorage.setItem(TOKEN_KEY,el('token').value);el('prompt').disabled=!token();el('send').disabled=!token();setStatus(token()?'Token saved for this browser session.':'Token cleared.')};el('newChat').onclick=newChat;el('composer').onsubmit=send;renderChats();if(chats[0])openChat(chats[0].id);
</script></main></body></html>`));

app.get('/health', (c) => c.json({ ok: true }));
app.use('/v1/*', async (c, next) => {
  const expected = c.env.API_AUTH_TOKEN;
  if (!expected || c.req.header('authorization') !== `Bearer ${expected}`) {
    return c.json({ error: 'unauthorized' }, 401);
  }
  await next();
});
app.route('/v1/agents/cloud-pi', createAgentRouter(CloudPi));

export default app;
