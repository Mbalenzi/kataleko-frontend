import { useEffect, useRef, useState } from 'react';
import { io, Socket } from 'socket.io-client';
import { API } from '../lib/api';
import { useAuth } from '../context/AuthContext';

type Msg = {
  id: string; text: string; senderId: string; readBy: string[]; createdAt: string;
  sender: { name: string; role: string };
};

export default function ChatPanel({ orderId, onClose }: { orderId: string; onClose: () => void }) {
  const { token, user } = useAuth();
  const [messages, setMessages] = useState<Msg[]>([]);
  const [text, setText] = useState('');
  const [peerTyping, setPeerTyping] = useState(false);
  const [online, setOnline] = useState(false);
  const socketRef = useRef<Socket | null>(null);
  const bottomRef = useRef<HTMLDivElement>(null);
  const typingTimer = useRef<any>(null);

  useEffect(() => {
    if (!token) return;
    const socket = io(API, { auth: { token }, transports: ['websocket'] });
    socketRef.current = socket;
    socket.on('authenticated', () => socket.emit('join_order', { orderId }));
    socket.on('chat_history', (h: Msg[]) => {
      setMessages(h);
      socket.emit('mark_read', { orderId });
    });
    socket.on('chat_message', (m: Msg) => {
      setMessages((prev) => [...prev, m]);
      if (m.senderId !== user?.id) socket.emit('mark_read', { orderId });
    });
    socket.on('message_read', () => socket.emit('join_order', { orderId }));
    socket.on('typing', (t: { userId: string; isTyping: boolean }) => {
      if (t.userId !== user?.id) setPeerTyping(t.isTyping);
    });
    socket.on('presence', (p: { online: boolean }) => setOnline(p.online));
    return () => { socket.close(); };
  }, [orderId, token, user]);

  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages, peerTyping]);

  function send() {
    if (!text.trim() || !socketRef.current) return;
    socketRef.current.emit('chat_message', { orderId, text: text.trim() });
    setText('');
  }

  function onType(value: string) {
    setText(value);
    socketRef.current?.emit('typing', { orderId, isTyping: true });
    clearTimeout(typingTimer.current);
    typingTimer.current = setTimeout(() => socketRef.current?.emit('typing', { orderId, isTyping: false }), 1200);
  }

  return (
    <div className="fixed inset-0 z-50 flex items-end justify-center bg-forest-950/60 backdrop-blur-sm sm:items-center sm:p-4">
      <div className="flex h-[75vh] w-full max-w-md flex-col overflow-hidden rounded-t-2xl bg-surface shadow-2xl sm:rounded-2xl">
        <div className="flex items-center justify-between bg-forest-900 p-3 text-white">
          <div>
            <p className="font-display font-extrabold">Order Chat</p>
            <p className="text-xs text-leaf-400">{online ? '🟢 Participant online' : '⚪ No one else online'}</p>
          </div>
          <button onClick={onClose} className="rounded-full bg-forest-700 px-3 py-1 font-bold">✕</button>
        </div>

        <div className="flex-1 space-y-2 overflow-y-auto bg-paper p-3">
          {messages.map((m) => {
            const mine = m.senderId === user?.id;
            const read = mine && m.readBy.length > 1;
            return (
              <div key={m.id} className={`flex ${mine ? 'justify-end' : 'justify-start'}`}>
                <div className={`max-w-[78%] rounded-2xl px-3 py-2 text-sm shadow ${mine ? 'bg-forest-700 text-white' : 'bg-surface ring-1 ring-forest-900/10'}`}>
                  {!mine && <p className="text-[10px] font-extrabold uppercase tracking-wide text-forest-700">{m.sender.name} · {m.sender.role}</p>}
                  <p>{m.text}</p>
                  {mine && <p className={`mt-1 text-right text-[10px] font-bold ${read ? 'text-acid-400' : 'text-white/60'}`}>{read ? '✓✓ Read' : '✓ Sent'}</p>}
                </div>
              </div>
            );
          })}
          {peerTyping && <p className="pl-2 text-xs italic text-ink-soft">✍️ The other party is typing…</p>}
          <div ref={bottomRef} />
        </div>

        <div className="flex gap-2 border-t border-forest-900/10 bg-surface p-3">
          <input
            className="flex-1 rounded-xl border border-forest-900/15 bg-white p-2 text-sm outline-none ring-forest-600/40 focus:ring-2"
            placeholder="Type a message…"
            value={text}
            onChange={(e) => onType(e.target.value)}
            onKeyDown={(e) => e.key === 'Enter' && send()}
          />
          <button onClick={send} className="rounded-xl bg-forest-700 px-4 font-display font-extrabold text-white shadow-[0_2px_0_#03170d]">Send</button>
        </div>
      </div>
    </div>
  );
}