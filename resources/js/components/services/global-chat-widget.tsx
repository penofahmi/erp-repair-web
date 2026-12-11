import { router } from '@inertiajs/react';
import { useEcho } from '@laravel/echo-react';
import {
    ArrowLeft,
    Bot,
    ExternalLink,
    GripHorizontal,
    Loader2,
    MessageCircle,
    MessageSquare,
    RefreshCw,
    Search,
    Send,
    Sparkles,
    User,
    X,
} from 'lucide-react';
import { useEffect, useMemo, useRef, useState } from 'react';
import { toast } from 'sonner';

import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { formatIndonesianPhone } from '@/lib/utils';
import { playNotificationSound } from '@/utils/notification-sound';

interface ChatMessage {
    id: number;
    direction: 'inbound' | 'outbound';
    message: string;
    resolved_by: string | null;
    created_at: string;
}

interface Contact {
    phone: string;
    last_activity: string;
    last_message: string;
    last_direction?: 'inbound' | 'outbound';
    customer_name: string | null;
    unread_count: number;
    latest_service_id?: number | null;
    latest_service_number?: string | null;
    latest_service_status?: string | null;
}

const MODAL_W = 390;
const MODAL_H = 540;
const FAB_SIZE = 56;
const DRAG_THRESHOLD_PX = 5;

function normalizeComparePhone(val: string): string {
    const digits = val.replace(/\D/g, '');
    if (digits.startsWith('62')) return digits.slice(2);
    if (digits.startsWith('0')) return digits.slice(1);
    return digits;
}

function formatTimeShort(iso: string): string {
    if (!iso) return '';
    const d = new Date(iso);
    if (Number.isNaN(d.getTime())) return '';
    return d.toLocaleTimeString('id-ID', { hour: '2-digit', minute: '2-digit' });
}

export function GlobalChatWidget() {
    const [isExpanded, setIsExpanded] = useState(false);
    const [view, setView] = useState<'contacts' | 'chat'>('contacts');
    const [isMobileViewport, setIsMobileViewport] = useState(false);

    const [contacts, setContacts] = useState<Contact[]>([]);
    const contactsRef = useRef<Contact[]>([]);
    useEffect(() => {
        contactsRef.current = contacts;
    }, [contacts]);

    const [contactSearch, setContactSearch] = useState('');
    const [loadingContacts, setLoadingContacts] = useState(false);
    const [phone, setPhone] = useState('');
    const [messages, setMessages] = useState<ChatMessage[]>([]);
    const [newMessage, setNewMessage] = useState('');
    const [loadingChat, setLoadingChat] = useState(false);
    const [isSending, setIsSending] = useState(false);
    const [isDraftingAi, setIsDraftingAi] = useState(false);
    const [hasLiveUnread, setHasLiveUnread] = useState(false);

    const messagesEndRef = useRef<HTMLDivElement>(null);
    const inputRef = useRef<HTMLInputElement>(null);
    const scrollToBottom = () => messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' });

    // Draggable state (Desktop only)
    const [position, setPosition] = useState({ x: 24, y: 24 });
    const dragState = useRef<{
        active: boolean;
        moved: boolean;
        startClientX: number;
        startClientY: number;
        offsetX: number;
        offsetY: number;
    }>({
        active: false,
        moved: false,
        startClientX: 0,
        startClientY: 0,
        offsetX: 0,
        offsetY: 0,
    });

    // Inisialisasi posisi awal & responsif saat resize layar
    useEffect(() => {
        const syncViewport = () => {
            const mobile = window.innerWidth < 640;
            setIsMobileViewport(mobile);
            setPosition((prev) => {
                if (prev.x === 24 && prev.y === 24) {
                    return {
                        x: Math.max(16, window.innerWidth - FAB_SIZE - 24),
                        y: Math.max(16, window.innerHeight - FAB_SIZE - 24),
                    };
                }
                const maxW = isExpanded ? MODAL_W : FAB_SIZE;
                const maxH = isExpanded ? MODAL_H : FAB_SIZE;
                return {
                    x: Math.max(12, Math.min(window.innerWidth - maxW - 12, prev.x)),
                    y: Math.max(12, Math.min(window.innerHeight - maxH - 12, prev.y)),
                };
            });
        };

        syncViewport();
        window.addEventListener('resize', syncViewport);
        return () => window.removeEventListener('resize', syncViewport);
    }, [isExpanded]);

    const handlePointerDown = (e: React.PointerEvent<HTMLElement>) => {
        if (isMobileViewport) return;
        dragState.current = {
            active: true,
            moved: false,
            startClientX: e.clientX,
            startClientY: e.clientY,
            offsetX: e.clientX - position.x,
            offsetY: e.clientY - position.y,
        };
        document.body.style.userSelect = 'none';
        e.currentTarget.setPointerCapture(e.pointerId);
    };

    const handlePointerMove = (e: React.PointerEvent<HTMLElement>) => {
        if (!dragState.current.active || isMobileViewport) return;
        const dx = Math.abs(e.clientX - dragState.current.startClientX);
        const dy = Math.abs(e.clientY - dragState.current.startClientY);
        if (dx > DRAG_THRESHOLD_PX || dy > DRAG_THRESHOLD_PX) {
            dragState.current.moved = true;
        }
        if (!dragState.current.moved) return;

        const w = isExpanded ? MODAL_W : FAB_SIZE;
        const h = isExpanded ? MODAL_H : FAB_SIZE;
        const newX = Math.max(12, Math.min(window.innerWidth - w - 12, e.clientX - dragState.current.offsetX));
        const newY = Math.max(12, Math.min(window.innerHeight - h - 12, e.clientY - dragState.current.offsetY));
        setPosition({ x: newX, y: newY });
    };

    const handlePointerUp = (e: React.PointerEvent<HTMLElement>) => {
        if (!dragState.current.active) return;
        dragState.current.active = false;
        document.body.style.userSelect = '';
        if (e.currentTarget.hasPointerCapture(e.pointerId)) {
            e.currentTarget.releasePointerCapture(e.pointerId);
        }
    };

    const openPanelNearCurrentPosition = () => {
        if (!isMobileViewport) {
            setPosition((prev) => ({
                x: Math.max(12, Math.min(prev.x, window.innerWidth - MODAL_W - 16)),
                y: Math.max(12, Math.min(prev.y, window.innerHeight - MODAL_H - 16)),
            }));
        }
        setHasLiveUnread(false);
        setIsExpanded(true);
    };

    // Global Event Listener (dari Lonceng Notifikasi atau Tombol Chat di Tabel Servis/CRM/Booking)
    useEffect(() => {
        const handleOpenChat = (e: Event) => {
            const incomingPhone = (e as CustomEvent)?.detail?.phone;
            openPanelNearCurrentPosition();

            if (incomingPhone) {
                setPhone(String(incomingPhone));
                setView('chat');
            } else {
                setView('contacts');
            }
        };
        window.addEventListener('open-global-chat', handleOpenChat);
        return () => window.removeEventListener('open-global-chat', handleOpenChat);
    }, [isMobileViewport]);

    const fetchContacts = async () => {
        if (contactsRef.current.length === 0) {
            setLoadingContacts(true);
        }
        try {
            const res = await fetch('/api/chats/contacts');
            if (!res.ok) return;
            const data: Contact[] = await res.json();
            setContacts(Array.isArray(data) ? data : []);
        } catch (err) {
            console.error(err);
        } finally {
            setLoadingContacts(false);
        }
    };

    useEffect(() => {
        void fetchContacts();
    }, []);

    useEffect(() => {
        if (isExpanded && view === 'contacts') {
            void fetchContacts();
        }
    }, [isExpanded, view]);

    useEffect(() => {
        if (!isExpanded || view !== 'chat' || !phone) return;

        const fetchMessages = async () => {
            setLoadingChat(true);
            try {
                const res = await fetch(`/api/chats/${encodeURIComponent(phone)}`);
                if (!res.ok) return;
                const data: ChatMessage[] = await res.json();
                setMessages(Array.isArray(data) ? data : []);
                setTimeout(() => {
                    scrollToBottom();
                    inputRef.current?.focus();
                }, 80);
            } catch (err) {
                console.error(err);
            } finally {
                setLoadingChat(false);
            }
        };

        void fetchMessages();
    }, [isExpanded, view, phone]);

    // WebSocket Listener Real-Time
    const activeStateRef = useRef({ isExpanded, view, phone });
    useEffect(() => {
        activeStateRef.current = { isExpanded, view, phone };
    }, [isExpanded, view, phone]);

    useEcho('admin.notifications', '.chat.new_message', (e: any) => {
        const {
            isExpanded: currentExpanded,
            view: currentView,
            phone: currentPhoneStr,
        } = activeStateRef.current;

        if (e?.chatLog?.direction === 'inbound') {
            playNotificationSound('message');
        }

        // Selalu segarkan daftar kontak agar unread_count & last_message akurat
        void fetchContacts();

        if (!currentExpanded) {
            if (e?.chatLog?.direction === 'inbound') {
                setHasLiveUnread(true);
            }
            return;
        }

        if (currentView === 'chat' && currentPhoneStr && e?.chatLog?.phone) {
            const incomingNorm = normalizeComparePhone(String(e.chatLog.phone));
            const currentNorm = normalizeComparePhone(currentPhoneStr);

            if (incomingNorm === currentNorm) {
                setMessages((prev) => {
                    if (prev.some((m) => m.id === e.chatLog.id)) return prev;
                    return [...prev, e.chatLog];
                });
                setTimeout(scrollToBottom, 80);
            }
        }
    });

    const handleSend = async (e: React.FormEvent) => {
        e.preventDefault();
        const textToSend = newMessage.trim();
        if (!textToSend || !phone || isSending) return;

        setNewMessage('');
        setIsSending(true);

        try {
            const xsrfCookie = document.cookie
                .split('; ')
                .find((row) => row.startsWith('XSRF-TOKEN='))
                ?.split('=')[1];
            const csrfHeaders: Record<string, string> = {
                'Content-Type': 'application/json',
                Accept: 'application/json',
                'X-Requested-With': 'XMLHttpRequest',
            };
            if (xsrfCookie) {
                csrfHeaders['X-XSRF-TOKEN'] = decodeURIComponent(xsrfCookie);
            } else {
                csrfHeaders['X-CSRF-TOKEN'] =
                    document.querySelector('meta[name="csrf-token"]')?.getAttribute('content') || '';
            }

            const sendRes = await fetch(`/api/chats/${encodeURIComponent(phone)}`, {
                method: 'POST',
                credentials: 'same-origin',
                headers: csrfHeaders,
                body: JSON.stringify({ message: textToSend }),
            });

            if (!sendRes.ok) {
                const errPayload = await sendRes.json().catch(() => null);
                setNewMessage(textToSend);
                toast.error(
                    errPayload?.error ||
                        'Gagal mengirim pesan WA. Pastikan WhatsApp Gateway aktif.',
                );
                return;
            }

            const historyRes = await fetch(`/api/chats/${encodeURIComponent(phone)}`);
            if (historyRes.ok) {
                const data: ChatMessage[] = await historyRes.json();
                setMessages(Array.isArray(data) ? data : []);
                setTimeout(scrollToBottom, 80);
            }

            // Update daftar kontak agar unread_count langsung turun ke 0
            void fetchContacts();
        } catch {
            setNewMessage(textToSend);
            toast.error('Koneksi gagal saat mengirim pesan WhatsApp.');
        } finally {
            setIsSending(false);
        }
    };

    const handleDraftWithAi = async () => {
        if (!phone || isDraftingAi || isSending) return;
        setIsDraftingAi(true);

        try {
            const xsrfCookie = document.cookie
                .split('; ')
                .find((row) => row.startsWith('XSRF-TOKEN='))
                ?.split('=')[1];
            const csrfHeaders: Record<string, string> = {
                'Content-Type': 'application/json',
                Accept: 'application/json',
                'X-Requested-With': 'XMLHttpRequest',
            };
            if (xsrfCookie) {
                csrfHeaders['X-XSRF-TOKEN'] = decodeURIComponent(xsrfCookie);
            } else {
                csrfHeaders['X-CSRF-TOKEN'] =
                    document.querySelector('meta[name="csrf-token"]')?.getAttribute('content') || '';
            }

            const res = await fetch('/api/ai/draft-wa-reply', {
                method: 'POST',
                credentials: 'same-origin',
                headers: csrfHeaders,
                body: JSON.stringify({
                    phone,
                    hint: newMessage.trim() || undefined,
                }),
            });

            const payload = await res.json().catch(() => null);
            if (!res.ok || !payload?.draft) {
                toast.error(payload?.error || 'Gagal membuat draf balasan AI.');
                return;
            }

            setNewMessage(payload.draft);
            toast.success('Draf balasan AI siap — cek dulu lalu klik Kirim.');
            setTimeout(() => inputRef.current?.focus(), 60);
        } catch {
            toast.error('Koneksi gagal saat meminta draf AI.');
        } finally {
            setIsDraftingAi(false);
        }
    };

    const totalUnreadCount = useMemo(
        () => contacts.reduce((sum, c) => sum + (c.unread_count || 0), 0),
        [contacts],
    );

    const activeContact = useMemo(() => {
        if (!phone) return null;
        const norm = normalizeComparePhone(phone);
        return contacts.find((c) => normalizeComparePhone(c.phone) === norm) ?? null;
    }, [contacts, phone]);

    const filteredContacts = useMemo(() => {
        const q = contactSearch.trim().toLowerCase();
        if (!q) return contacts;
        const normQ = normalizeComparePhone(q);
        return contacts.filter((c) => {
            const nameMatch = (c.customer_name || '').toLowerCase().includes(q);
            const phoneMatch =
                c.phone.toLowerCase().includes(q) ||
                (normQ.length >= 3 && normalizeComparePhone(c.phone).includes(normQ));
            const msgMatch = (c.last_message || '').toLowerCase().includes(q);
            const orderMatch = (c.latest_service_number || '').toLowerCase().includes(q);
            return nameMatch || phoneMatch || msgMatch || orderMatch;
        });
    }, [contacts, contactSearch]);

    const handleClosePanel = () => {
        setIsExpanded(false);
        if (!isMobileViewport) {
            setPosition({
                x: Math.max(16, window.innerWidth - FAB_SIZE - 24),
                y: Math.max(16, window.innerHeight - FAB_SIZE - 24),
            });
        }
    };

    // ==========================================
    // RENDER FAB (COLLAPSED)
    // ==========================================
    if (!isExpanded) {
        const badgeCount = totalUnreadCount;
        const showRedDot = hasLiveUnread || badgeCount > 0;

        return (
            <Button
                type="button"
                className="fixed z-[90] flex h-14 w-14 cursor-grab touch-none items-center justify-center rounded-full bg-emerald-600 text-white shadow-lg transition-transform hover:scale-105 hover:bg-emerald-700 active:cursor-grabbing"
                style={
                    isMobileViewport
                        ? { right: 16, bottom: 16 }
                        : { top: position.y, left: position.x }
                }
                onPointerDown={handlePointerDown}
                onPointerMove={handlePointerMove}
                onPointerUp={handlePointerUp}
                onClick={() => {
                    if (dragState.current.moved) return;
                    openPanelNearCurrentPosition();
                    setView('contacts');
                }}
                title="WhatsApp Mini — Live Chat Pelanggan"
            >
                <MessageCircle className="h-6 w-6" />
                {showRedDot && (
                    <span className="absolute -top-1 -right-1 flex h-5 min-w-5 items-center justify-center rounded-full border-2 border-background bg-rose-500 px-1 font-mono text-xs font-bold text-white shadow-sm">
                        {badgeCount > 0 ? (badgeCount > 99 ? '99+' : badgeCount) : ''}
                    </span>
                )}
            </Button>
        );
    }

    // ==========================================
    // RENDER PANEL (EXPANDED)
    // ==========================================
    return (
        <div
            className={
                isMobileViewport
                    ? 'fixed inset-x-3 bottom-3 z-[90] flex h-[76dvh] max-h-[560px] flex-col overflow-hidden rounded-2xl border bg-card shadow-2xl'
                    : 'fixed z-[90] flex h-[540px] w-[390px] flex-col overflow-hidden rounded-2xl border bg-card shadow-2xl'
            }
            style={isMobileViewport ? undefined : { top: position.y, left: position.x }}
        >
            {/* HEADER */}
            <div
                className={`flex shrink-0 items-center justify-between gap-2 border-b bg-emerald-600 px-3 py-2.5 text-white ${
                    isMobileViewport ? '' : 'cursor-move touch-none'
                }`}
                onPointerDown={handlePointerDown}
                onPointerMove={handlePointerMove}
                onPointerUp={handlePointerUp}
            >
                <div className="flex min-w-0 items-center gap-2">
                    {view === 'chat' && (
                        <Button
                            type="button"
                            variant="ghost"
                            size="icon"
                            onPointerDown={(e) => e.stopPropagation()}
                            onClick={(e) => {
                                e.stopPropagation();
                                setView('contacts');
                            }}
                            className="h-8 w-8 shrink-0 rounded-full text-emerald-50 hover:bg-emerald-700 hover:text-white"
                            aria-label="Kembali ke daftar kontak"
                        >
                            <ArrowLeft className="h-4 w-4" />
                        </Button>
                    )}

                    <div className="min-w-0">
                        <div className="flex items-center gap-1.5">
                            <h3 className="truncate text-sm font-bold select-none">
                                {view === 'contacts'
                                    ? 'WhatsApp Mini'
                                    : activeContact?.customer_name ||
                                      formatIndonesianPhone(phone)}
                            </h3>
                            {!isMobileViewport && (
                                <GripHorizontal className="h-3.5 w-3.5 shrink-0 text-emerald-200/70" />
                            )}
                        </div>
                        {view === 'chat' ? (
                            <p className="truncate font-mono text-xs text-emerald-100 select-none">
                                {formatIndonesianPhone(phone)}
                            </p>
                        ) : (
                            <p className="text-xs text-emerald-100/90 select-none">
                                {totalUnreadCount > 0
                                    ? `${totalUnreadCount} pesan belum dibalas`
                                    : 'Semua percakapan terbaca'}
                            </p>
                        )}
                    </div>
                </div>

                <div
                    className="flex shrink-0 items-center gap-1"
                    onPointerDown={(e) => e.stopPropagation()}
                >
                    {view === 'chat' && activeContact?.latest_service_id && (
                        <Button
                            type="button"
                            variant="ghost"
                            size="sm"
                            onClick={() => {
                                router.visit(`/services/${activeContact.latest_service_id}`);
                            }}
                            title={`Buka Nota ${activeContact.latest_service_number}`}
                            className="h-7 rounded-full bg-white/15 px-2.5 text-xs text-white hover:bg-white/25 hover:text-white"
                        >
                            <ExternalLink className="mr-1 h-3 w-3" />
                            Nota
                        </Button>
                    )}
                    {view === 'contacts' && (
                        <Button
                            type="button"
                            variant="ghost"
                            size="icon"
                            onClick={() => void fetchContacts()}
                            title="Segarkan daftar chat"
                            className="h-8 w-8 rounded-full text-emerald-50 hover:bg-emerald-700 hover:text-white"
                        >
                            <RefreshCw
                                className={`h-3.5 w-3.5 ${loadingContacts ? 'animate-spin' : ''}`}
                            />
                        </Button>
                    )}
                    <Button
                        type="button"
                        variant="ghost"
                        size="icon"
                        onClick={handleClosePanel}
                        aria-label="Tutup WhatsApp Mini"
                        className="h-8 w-8 rounded-full text-emerald-50 hover:bg-emerald-700 hover:text-white"
                    >
                        <X className="h-4 w-4" />
                    </Button>
                </div>
            </div>

            {/* BODY: DAFTAR KONTAK */}
            {view === 'contacts' && (
                <>
                    <div className="shrink-0 border-b bg-muted/30 p-2.5">
                        <div className="relative">
                            <Search className="pointer-events-none absolute top-2.5 left-2.5 h-4 w-4 text-muted-foreground" />
                            <Input
                                value={contactSearch}
                                onChange={(e) => setContactSearch(e.target.value)}
                                placeholder="Cari nama, no. HP, atau isi pesan..."
                                className="h-9 bg-background pr-8 pl-8 text-xs"
                            />
                            {contactSearch && (
                                <button
                                    type="button"
                                    onClick={() => setContactSearch('')}
                                    className="absolute top-2 right-2 rounded p-0.5 text-muted-foreground hover:text-foreground"
                                    aria-label="Hapus pencarian"
                                >
                                    <X className="h-3.5 w-3.5" />
                                </button>
                            )}
                        </div>
                    </div>

                    <div className="flex flex-1 flex-col overflow-y-auto bg-muted/20 p-2">
                        {loadingContacts ? (
                            <div className="flex h-full items-center justify-center">
                                <Loader2 className="h-6 w-6 animate-spin text-emerald-600" />
                            </div>
                        ) : filteredContacts.length === 0 ? (
                            <div className="my-auto rounded-xl border bg-card p-6 text-center text-sm text-muted-foreground">
                                <MessageSquare className="mx-auto mb-2 h-8 w-8 opacity-30" />
                                {contactSearch
                                    ? 'Kontak tidak ditemukan.'
                                    : 'Belum ada percakapan WhatsApp.'}
                            </div>
                        ) : (
                            <div className="flex flex-col gap-1.5">
                                {filteredContacts.map((contact) => {
                                    const hasUnread = contact.unread_count > 0;
                                    return (
                                        <button
                                            key={contact.phone}
                                            type="button"
                                            onClick={() => {
                                                setPhone(contact.phone);
                                                setView('chat');
                                            }}
                                            className="flex w-full cursor-pointer items-start gap-3 rounded-xl border border-transparent bg-card p-3 text-left shadow-2xs transition-colors hover:border-emerald-500/30 hover:bg-muted/50"
                                        >
                                            <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-emerald-100 text-emerald-700 dark:bg-emerald-950/70 dark:text-emerald-300">
                                                <User className="h-5 w-5" />
                                            </div>
                                            <div className="min-w-0 flex-1">
                                                <div className="flex items-center justify-between gap-2">
                                                    <h4
                                                        className={`truncate text-sm ${
                                                            hasUnread
                                                                ? 'font-bold text-emerald-700 dark:text-emerald-400'
                                                                : 'font-semibold text-foreground'
                                                        }`}
                                                    >
                                                        {contact.customer_name ||
                                                            formatIndonesianPhone(contact.phone)}
                                                    </h4>
                                                    <span
                                                        className={`shrink-0 font-mono text-xs ${
                                                            hasUnread
                                                                ? 'font-bold text-emerald-600 dark:text-emerald-400'
                                                                : 'text-muted-foreground'
                                                        }`}
                                                    >
                                                        {formatTimeShort(contact.last_activity)}
                                                    </span>
                                                </div>

                                                {contact.latest_service_number && (
                                                    <div className="mt-0.5 flex items-center gap-1.5">
                                                        <Badge
                                                            variant="secondary"
                                                            className="px-1.5 py-0 font-mono text-xs font-normal"
                                                        >
                                                            {contact.latest_service_number}
                                                        </Badge>
                                                        {contact.latest_service_status && (
                                                            <span className="truncate text-xs text-muted-foreground">
                                                                {contact.latest_service_status}
                                                            </span>
                                                        )}
                                                    </div>
                                                )}

                                                <div className="mt-1 flex items-center justify-between gap-2">
                                                    <p
                                                        className={`truncate text-xs ${
                                                            hasUnread
                                                                ? 'font-semibold text-foreground'
                                                                : 'text-muted-foreground'
                                                        }`}
                                                    >
                                                        {contact.last_direction === 'outbound'
                                                            ? 'Anda: '
                                                            : ''}
                                                        {contact.last_message}
                                                    </p>
                                                    {hasUnread && (
                                                        <span className="flex h-5 min-w-5 shrink-0 items-center justify-center rounded-full bg-emerald-600 px-1.5 font-mono text-xs font-bold text-white">
                                                            {contact.unread_count}
                                                        </span>
                                                    )}
                                                </div>
                                            </div>
                                        </button>
                                    );
                                })}
                            </div>
                        )}
                    </div>
                </>
            )}

            {/* BODY: RUANG CHAT */}
            {view === 'chat' && (
                <>
                    <div className="flex flex-1 flex-col gap-2.5 overflow-y-auto bg-muted/30 p-3.5 dark:bg-background/60">
                        {loadingChat ? (
                            <div className="flex h-full items-center justify-center">
                                <Loader2 className="h-6 w-6 animate-spin text-emerald-600" />
                            </div>
                        ) : messages.length === 0 ? (
                            <div className="my-auto rounded-xl border bg-card px-4 py-3 text-center text-xs text-muted-foreground">
                                Belum ada riwayat percakapan. Ketik pesan di bawah untuk memulai chat.
                            </div>
                        ) : (
                            messages.map((msg) => {
                                const isMe = msg.direction === 'outbound';
                                const isAiReply =
                                    isMe &&
                                    (msg.resolved_by === 'nlp_model' ||
                                        msg.resolved_by === 'llm_model' ||
                                        msg.resolved_by === 'system');

                                return (
                                    <div
                                        key={msg.id}
                                        className={`flex ${isMe ? 'justify-end' : 'justify-start'}`}
                                    >
                                        <div
                                            className={`max-w-[85%] rounded-2xl px-3.5 py-2 shadow-2xs ${
                                                isMe
                                                    ? 'rounded-tr-xs bg-emerald-600 text-white dark:bg-emerald-700'
                                                    : 'rounded-tl-xs border bg-card text-foreground'
                                            }`}
                                        >
                                            <p className="text-xs leading-relaxed break-words whitespace-pre-wrap">
                                                {msg.message}
                                            </p>
                                            <div
                                                className={`mt-1 flex items-center justify-end gap-1.5 text-xs ${
                                                    isMe
                                                        ? 'text-emerald-100/80'
                                                        : 'text-muted-foreground'
                                                }`}
                                            >
                                                {isAiReply && (
                                                    <span className="inline-flex items-center gap-0.5">
                                                        <Bot className="h-3 w-3" />
                                                        Bot
                                                    </span>
                                                )}
                                                <span className="font-mono">
                                                    {formatTimeShort(msg.created_at)}
                                                </span>
                                            </div>
                                        </div>
                                    </div>
                                );
                            })
                        )}
                        <div ref={messagesEndRef} />
                    </div>

                    <form
                        onSubmit={handleSend}
                        className="flex shrink-0 items-center gap-1.5 border-t bg-card p-2.5"
                    >
                        <Button
                            type="button"
                            variant="outline"
                            size="icon"
                            disabled={isSending || isDraftingAi || messages.length === 0}
                            onClick={() => void handleDraftWithAi()}
                            title="Bantu susun balasan dengan AI (berbasis data DB, bisa diedit sebelum kirim)"
                            className="h-9 w-9 shrink-0 border-primary/30 text-primary hover:bg-primary/10 hover:text-primary"
                            aria-label="Bantu susun balasan dengan AI"
                        >
                            {isDraftingAi ? (
                                <Loader2 className="h-4 w-4 animate-spin" />
                            ) : (
                                <Sparkles className="h-4 w-4" />
                            )}
                        </Button>
                        <Input
                            ref={inputRef}
                            disabled={isSending || isDraftingAi}
                            placeholder={
                                isDraftingAi
                                    ? 'AI sedang menyusun draf balasan...'
                                    : 'Ketik balasan (atau klik ✨ untuk draf AI)...'
                            }
                            className="h-9 flex-1 bg-background text-sm focus-visible:ring-emerald-500"
                            value={newMessage}
                            onChange={(e) => setNewMessage(e.target.value)}
                        />
                        <Button
                            disabled={isSending || isDraftingAi || !newMessage.trim()}
                            type="submit"
                            size="icon"
                            className="h-9 w-9 shrink-0 bg-emerald-600 text-white hover:bg-emerald-700"
                            aria-label="Kirim pesan"
                        >
                            {isSending ? (
                                <Loader2 className="h-4 w-4 animate-spin" />
                            ) : (
                                <Send className="h-4 w-4" />
                            )}
                        </Button>
                    </form>
                </>
            )}
        </div>
    );
}
