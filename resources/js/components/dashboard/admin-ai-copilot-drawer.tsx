import axios from 'axios';
import { Bot, Loader2, RotateCcw, Send, Sparkles, User, X } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import ReactMarkdown from 'react-markdown';
import remarkGfm from 'remark-gfm';

import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { formatRoleLabel, usePermission } from '@/hooks/use-permission';

interface CopilotMessage {
    role: 'user' | 'assistant';
    content: string;
}

export function AdminAiCopilotDrawer() {
    const { can, roles } = usePermission();
    const canViewFinance = can('dashboard.view_finance');
    const roleLabel = roles.length > 0 ? formatRoleLabel(roles[0]) : 'Staf';

    const welcomeMessage: CopilotMessage = {
        role: 'assistant',
        content: canViewFinance
            ? 'Halo! Saya **AI Copilot Internal** yang terhubung langsung ke database toko (*read-only*). Tanyakan omzet, arus kas, servis menginap, stok sparepart kritis, atau booking online.'
            : 'Halo! Saya **AI Copilot Internal** (*read-only*). Tanyakan status antrean servis, unit menginap > 3 hari, cek nota `SRV-...`, atau ketersediaan sparepart di gudang.',
    };

    const quickPrompts = canViewFinance
        ? [
              'Ringkasan omzet & laci kas hari ini?',
              'Servis mana saja yang menginap > 3 hari?',
              'Sparepart apa saja yang stoknya kritis/minus?',
              'Ada booking online yang menunggu konfirmasi?',
              'Unit servis apa yang sudah selesai siap diambil?',
          ]
        : [
              'Ringkasan antrean servis saat ini?',
              'Servis mana saja yang menginap > 3 hari?',
              'Sparepart apa saja yang stoknya kritis/minus?',
              'Unit mana yang menunggu konfirmasi biaya?',
          ];

    const [open, setOpen] = useState(false);
    const [input, setInput] = useState('');
    const [loading, setLoading] = useState(false);
    const [messages, setMessages] = useState<CopilotMessage[]>([welcomeMessage]);

    const bottomRef = useRef<HTMLDivElement>(null);
    const inputRef = useRef<HTMLInputElement>(null);

    useEffect(() => {
        if (!open) return;
        bottomRef.current?.scrollIntoView({ behavior: 'smooth' });
        const t = setTimeout(() => inputRef.current?.focus(), 100);
        return () => clearTimeout(t);
    }, [open, messages, loading]);

    useEffect(() => {
        if (!open) return;
        const onKeyDown = (e: KeyboardEvent) => {
            if (e.key === 'Escape') setOpen(false);
        };
        window.addEventListener('keydown', onKeyDown);
        return () => window.removeEventListener('keydown', onKeyDown);
    }, [open]);

    const sendQuestion = async (text: string) => {
        const trimmed = text.trim();
        if (!trimmed || loading) return;

        const nextHistory = messages
            .slice(1) // lewati pesan sambutan awal
            .slice(-10);

        setMessages((prev) => [...prev, { role: 'user', content: trimmed }]);
        setInput('');
        setLoading(true);

        try {
            const res = await axios.post('/api/ai/admin-chat', {
                message: trimmed,
                history: nextHistory,
            });

            const reply =
                res.data?.reply || 'Maaf, saya tidak menerima respons dari AI Copilot.';
            setMessages((prev) => [...prev, { role: 'assistant', content: reply }]);
        } catch (err: any) {
            const fallback =
                err?.response?.data?.reply ||
                'Gagal menghubungi AI Copilot. Pastikan koneksi internet & GROQ_API_KEY aktif.';
            setMessages((prev) => [...prev, { role: 'assistant', content: fallback }]);
        } finally {
            setLoading(false);
        }
    };

    const handleSubmit = (e: React.FormEvent) => {
        e.preventDefault();
        void sendQuestion(input);
    };

    const handleReset = () => {
        setMessages([welcomeMessage]);
        setInput('');
    };

    const drawerPortal =
        open && typeof document !== 'undefined'
            ? createPortal(
                  <div className="fixed inset-0 z-[130] flex justify-end">
                      {/* Backdrop */}
                      <div
                          onClick={() => setOpen(false)}
                          className="absolute inset-0 bg-black/45 backdrop-blur-xs"
                      />

                      {/* Drawer Panel */}
                      <div className="relative z-10 flex h-dvh w-full max-w-md flex-col border-l bg-card text-card-foreground shadow-2xl">
                          {/* Header */}
                          <div className="flex shrink-0 items-center justify-between gap-2 border-b bg-muted/40 px-4 py-3">
                              <div className="flex items-center gap-2.5">
                                  <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-primary/15 text-primary">
                                      <Sparkles className="h-4 w-4" />
                                  </div>
                                  <div>
                                      <div className="flex items-center gap-2">
                                          <h3 className="text-sm font-bold text-foreground">
                                              AI Copilot Admin
                                          </h3>
                                          <Badge variant="secondary" className="text-xs font-normal">
                                              {roleLabel}
                                          </Badge>
                                      </div>
                                      <p className="text-xs text-muted-foreground">
                                          Asisten data toko real-time
                                      </p>
                                  </div>
                              </div>

                              <div className="flex items-center gap-1">
                                  <Button
                                      type="button"
                                      variant="ghost"
                                      size="icon"
                                      onClick={handleReset}
                                      title="Mulai percakapan baru"
                                      className="h-8 w-8 text-muted-foreground hover:text-foreground"
                                  >
                                      <RotateCcw className="h-4 w-4" />
                                  </Button>
                                  <Button
                                      type="button"
                                      variant="ghost"
                                      size="icon"
                                      onClick={() => setOpen(false)}
                                      aria-label="Tutup AI Copilot"
                                      className="h-8 w-8 text-muted-foreground hover:text-foreground"
                                  >
                                      <X className="h-4 w-4" />
                                  </Button>
                              </div>
                          </div>

                          {/* Messages Area */}
                          <div className="flex-1 space-y-4 overflow-y-auto p-4">
                              {messages.map((msg, idx) => {
                                  const isUser = msg.role === 'user';
                                  return (
                                      <div
                                          key={idx}
                                          className={`flex gap-2.5 ${isUser ? 'flex-row-reverse' : 'flex-row'}`}
                                      >
                                          <div
                                              className={`flex h-7 w-7 shrink-0 items-center justify-center rounded-full ${
                                                  isUser
                                                      ? 'bg-muted text-muted-foreground'
                                                      : 'bg-primary/15 text-primary'
                                              }`}
                                          >
                                              {isUser ? (
                                                  <User className="h-3.5 w-3.5" />
                                              ) : (
                                                  <Bot className="h-3.5 w-3.5" />
                                              )}
                                          </div>
                                          <div
                                              className={`max-w-[84%] rounded-2xl px-3.5 py-2.5 text-sm leading-relaxed ${
                                                  isUser
                                                      ? 'rounded-tr-xs bg-primary text-primary-foreground'
                                                      : 'rounded-tl-xs border bg-muted/40 text-foreground'
                                              }`}
                                          >
                                              {isUser ? (
                                                  <p className="whitespace-pre-wrap">{msg.content}</p>
                                              ) : (
                                                  <div className="prose prose-sm dark:prose-invert max-w-none prose-p:my-1 prose-ul:my-1 prose-li:my-0.5">
                                                      <ReactMarkdown remarkPlugins={[remarkGfm]}>
                                                          {msg.content}
                                                      </ReactMarkdown>
                                                  </div>
                                              )}
                                          </div>
                                      </div>
                                  );
                              })}

                              {loading && (
                                  <div className="flex items-center gap-2.5">
                                      <div className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-primary/15 text-primary">
                                          <Loader2 className="h-3.5 w-3.5 animate-spin" />
                                      </div>
                                      <div className="rounded-2xl rounded-tl-xs border bg-muted/40 px-3.5 py-2 text-xs text-muted-foreground">
                                          Mengecek database toko...
                                      </div>
                                  </div>
                              )}

                              {/* Quick Prompts saat baru mulai */}
                              {messages.length === 1 && !loading && (
                                  <div className="space-y-2 pt-2">
                                      <p className="text-xs font-medium text-muted-foreground">
                                          Contoh pertanyaan cepat:
                                      </p>
                                      <div className="flex flex-wrap gap-1.5">
                                          {quickPrompts.map((q) => (
                                              <button
                                                  key={q}
                                                  type="button"
                                                  onClick={() => void sendQuestion(q)}
                                                  className="cursor-pointer rounded-full border bg-background px-3 py-1.5 text-left text-xs text-foreground transition-colors hover:border-primary/50 hover:bg-primary/5"
                                              >
                                                  {q}
                                              </button>
                                          ))}
                                      </div>
                                  </div>
                              )}

                              <div ref={bottomRef} />
                          </div>

                          {/* Input Form */}
                          <form
                              onSubmit={handleSubmit}
                              className="flex shrink-0 items-center gap-2 border-t bg-muted/20 p-3"
                          >
                              <Input
                                  ref={inputRef}
                                  value={input}
                                  onChange={(e) => setInput(e.target.value)}
                                  disabled={loading}
                                  placeholder="Tanya omzet, stok kritis, nota servis..."
                                  className="h-10 flex-1 bg-background text-sm"
                              />
                              <Button
                                  type="submit"
                                  size="icon"
                                  disabled={loading || !input.trim()}
                                  className="h-10 w-10 shrink-0"
                                  aria-label="Kirim pertanyaan"
                              >
                                  {loading ? (
                                      <Loader2 className="h-4 w-4 animate-spin" />
                                  ) : (
                                      <Send className="h-4 w-4" />
                                  )}
                              </Button>
                          </form>
                      </div>
                  </div>,
                  document.body,
              )
            : null;

    return (
        <>
            <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={() => setOpen(true)}
                title="Buka AI Copilot Admin"
                className="h-9 gap-1.5 rounded-lg border-primary/25 bg-primary/5 px-2.5 text-xs font-semibold text-primary hover:bg-primary/10 hover:text-primary"
            >
                <Sparkles className="h-4 w-4" />
                <span className="hidden sm:inline">AI Copilot</span>
            </Button>

            {drawerPortal}
        </>
    );
}

