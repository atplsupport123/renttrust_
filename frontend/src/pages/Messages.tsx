import { FormEvent, useEffect, useState } from 'react';
import { ErrorNote, PageHeader } from '../components/ui';
import { api } from '../lib/api';

export default function Messages() {
  const [convos, setConvos] = useState<any[]>([]);
  const [active, setActive] = useState<string | null>(null);
  const [msgs, setMsgs] = useState<any[]>([]);
  const [text, setText] = useState('');
  const [error, setError] = useState('');

  useEffect(() => {
    api<any[]>('/messages/conversations').then((c) => { setConvos(c); if (c[0]) setActive(c[0].user_id); }).catch((e) => setError(e.message));
  }, []);
  useEffect(() => {
    if (active) api<any[]>(`/messages/${active}`).then(setMsgs).catch((e) => setError(e.message));
  }, [active]);

  const send = async (e: FormEvent) => {
    e.preventDefault();
    if (!text.trim() || !active) return;
    try { const m = await api('/messages', { body: { to: active, body: text.trim() } }); setMsgs([...msgs, m]); setText(''); }
    catch (err: any) { setError(err.message); }
  };

  return (
    <>
      <PageHeader title="Messages" subtitle="Chat with tenants, landlords and support" />
      {error && <div className="mb-4"><ErrorNote message={error} /></div>}
      <div className="card grid min-h-[28rem] !p-0 md:grid-cols-[16rem_1fr]">
        <ul className="border-b border-slate-200 p-3 md:border-b-0 md:border-r">
          {convos.length === 0 && <li className="p-3 text-sm text-ink-soft">No conversations yet.</li>}
          {convos.map((c) => (
            <li key={c.user_id}>
              <button onClick={() => setActive(c.user_id)} className={`flex w-full items-center gap-3 rounded-xl p-2.5 text-left ${active === c.user_id ? 'bg-brand-100' : 'hover:bg-canvas'}`}>
                <span className="grid h-9 w-9 shrink-0 place-items-center rounded-full bg-gradient-to-br from-gold to-gold-300 font-bold text-forest-800">{c.name[0]}</span>
                <span className="min-w-0"><span className="block font-bold">{c.name}</span><span className="block truncate text-xs text-ink-soft">{c.last_message}</span></span>
              </button>
            </li>
          ))}
        </ul>
        <div className="flex flex-col p-4">
          <div className="flex flex-1 flex-col gap-2">
            {msgs.map((m) => (
              <p key={m.id} className={`max-w-[75%] rounded-2xl px-4 py-2 text-sm ${m.mine ? 'self-end bg-brand text-white' : 'self-start bg-brand-100'}`}>{m.body}</p>
            ))}
          </div>
          <form onSubmit={send} className="mt-4 flex gap-3">
            <input className="input" placeholder="Type a message" value={text} onChange={(e) => setText(e.target.value)} aria-label="Message" />
            <button className="btn-primary" disabled={!active}>Send</button>
          </form>
        </div>
      </div>
    </>
  );
}
