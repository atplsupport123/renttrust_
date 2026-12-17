import { FormEvent, useEffect, useState } from 'react';
import { ErrorNote, PageHeader } from '../components/ui';
import { api } from '../lib/api';

export default function Messages() {
  const [convos, setConvos] = useState<any[]>([]);
  const [active, setActive] = useState<string | null>(null);
  const [msgs, setMsgs] = useState<any[]>([]);
  const [text, setText] = useState('');
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(true);
  const [sending, setSending] = useState(false);

  useEffect(() => {
    let mounted = true;
    api<any[]>('/messages/conversations').then((c) => {
      if (!mounted) return;
      setConvos(c);
      setActive((current) => current && c.some((item) => item.user_id === current) ? current : c[0]?.user_id ?? null);
    }).catch((e) => { if (mounted) setError(e.message); }).finally(() => { if (mounted) setLoading(false); });
    return () => { mounted = false; };
  }, []);
  useEffect(() => {
    let mounted = true;
    setMsgs([]);
    if (active) api<any[]>(`/messages/${active}`).then((items) => { if (mounted) setMsgs(items); }).catch((e) => { if (mounted) setError(e.message); });
    return () => { mounted = false; };
  }, [active]);

  const send = async (e: FormEvent) => {
    e.preventDefault();
    if (!text.trim() || !active) return;
    setSending(true);
    setError('');
    try {
      const m = await api<any>('/messages', { body: { to: active, body: text.trim() } });
      setMsgs((items) => [...items, m]);
      setConvos((items) => items.map((item) => item.user_id === active ? { ...item, last_message: m.body, created_at: m.created_at } : item));
      setText('');
    } catch (err: any) { setError(err.message); }
    finally { setSending(false); }
  };

  const activeConvo = convos.find((c) => c.user_id === active);

  return (
    <>
      <PageHeader title="Messages" subtitle="Chat with your landlord or tenants" />
      {error && <div className="mb-4"><ErrorNote message={error} /></div>}
      <div className="card grid min-h-[28rem] !p-0 md:grid-cols-[16rem_1fr]">
        <ul className="border-b border-slate-200 p-3 md:border-b-0 md:border-r">
          {loading && <li className="p-3 text-sm text-ink-soft">Loading conversations…</li>}
          {!loading && convos.length === 0 && <li className="p-3 text-sm text-ink-soft">No landlord or tenant linked to this account yet.</li>}
          {convos.map((c) => (
            <li key={c.user_id}>
              <button onClick={() => setActive(c.user_id)} className={`flex w-full items-center gap-3 rounded-xl p-2.5 text-left ${active === c.user_id ? 'bg-brand-100' : 'hover:bg-canvas'}`}>
                <span className="grid h-9 w-9 shrink-0 place-items-center rounded-full bg-gradient-to-br from-gold to-gold-300 font-bold text-forest-800">{c.name?.[0] ?? '?'}</span>
                <span className="min-w-0"><span className="block font-bold">{c.name}</span><span className="block truncate text-xs text-ink-soft">{c.last_message || 'Start a conversation'}</span></span>
              </button>
            </li>
          ))}
        </ul>
        <div className="flex min-h-[28rem] flex-col p-4">
          <div className="mb-3 border-b border-slate-200 pb-3 font-bold">{activeConvo ? `Chat with ${activeConvo.name}` : 'Select a conversation'}</div>
          <div className="flex flex-1 flex-col gap-2 overflow-y-auto" aria-live="polite">
            {active && msgs.length === 0 && <p className="m-auto text-sm text-ink-soft">No messages yet. Say hello to start the chat.</p>}
            {msgs.map((m) => (
              <div key={m.id} className={`flex max-w-[85%] flex-col ${m.mine ? 'self-end items-end' : 'self-start items-start'}`}>
                <p className={`rounded-2xl px-4 py-2 text-sm ${m.mine ? 'bg-brand text-white' : 'bg-brand-100'}`}>{m.body}</p>
                {m.created_at && <time className="mt-1 px-1 text-[11px] text-ink-soft">{new Date(m.created_at).toLocaleString()}</time>}
              </div>
            ))}
          </div>
          <form onSubmit={send} className="mt-4 flex gap-3">
            <input className="input" placeholder="Write a message…" value={text} onChange={(e) => setText(e.target.value)} aria-label="Message" disabled={!active || sending} />
            <button className="btn-primary" disabled={!active || !text.trim() || sending}>{sending ? 'Sending…' : 'Send'}</button>
          </form>
        </div>
      </div>
    </>
  );
}
