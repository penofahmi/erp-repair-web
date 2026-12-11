import { Head, useForm } from '@inertiajs/react';
import {
    Award,
    CheckCircle2,
    Clock,
    Cpu,
    HardDrive,
    Headphones,
    ImagePlus,
    Laptop,
    Loader2,
    Monitor,
    Plus,
    RefreshCw,
    Save,
    ShieldCheck,
    Sparkles,
    Tag,
    ThumbsUp,
    Trash2,
    Truck,
    Wrench,
    X,
    Zap,
} from 'lucide-react';
import type { FormEventHandler } from 'react';
import { useState } from 'react';

import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import Heading from '@/components/ui/heading';
import { Input } from '@/components/ui/input';
import InputError from '@/components/ui/input-error';
import { Label } from '@/components/ui/label';
import {
    Select,
    SelectContent,
    SelectItem,
    SelectTrigger,
    SelectValue,
} from '@/components/ui/select';
import { Textarea } from '@/components/ui/textarea';

const ICON_OPTIONS = [
    { name: 'Wrench', label: 'Servis / Perbaikan', Icon: Wrench },
    { name: 'Laptop', label: 'Laptop / Unit', Icon: Laptop },
    { name: 'RefreshCw', label: 'Tukar Tambah', Icon: RefreshCw },
    { name: 'ShieldCheck', label: 'Garansi / Aman', Icon: ShieldCheck },
    { name: 'CheckCircle2', label: 'Terpercaya / QC', Icon: CheckCircle2 },
    { name: 'Award', label: 'Kualitas Terbaik', Icon: Award },
    { name: 'Tag', label: 'Harga Transparan', Icon: Tag },
    { name: 'Cpu', label: 'Hardware / Upgrade', Icon: Cpu },
    { name: 'HardDrive', label: 'SSD / Storage', Icon: HardDrive },
    { name: 'Monitor', label: 'Layar / LCD', Icon: Monitor },
    { name: 'Clock', label: 'Proses Cepat', Icon: Clock },
    { name: 'Zap', label: 'Kilat / Responsif', Icon: Zap },
    { name: 'Headphones', label: 'Konsultasi / CS', Icon: Headphones },
    { name: 'Sparkles', label: 'Kondisi Mulus', Icon: Sparkles },
    { name: 'ThumbsUp', label: 'Rekomendasi', Icon: ThumbsUp },
    { name: 'Truck', label: 'Antar / Jemput', Icon: Truck },
] as const;

export default function StoreSettings({ store }: { store: any }) {
    const [logoPreview, setLogoPreview] = useState<string | null>(store.logo_path || null);
    const [newSliderPreviews, setNewSliderPreviews] = useState<string[]>([]);

    const { data, setData, post, processing, errors } = useForm({
        store_name: store.store_name || '',
        hero_badge: store.hero_badge || '',
        hero_headline: store.hero_headline || '',
        hero_headline_highlight: store.hero_headline_highlight || '',
        hero_description: store.hero_description || '',
        address: store.address || '',
        phone: store.phone || '',
        whatsapp_url: store.whatsapp_url || '',
        facebook_url: store.facebook_url || '',
        instagram_url: store.instagram_url || '',
        tiktok_url: store.tiktok_url || '',
        youtube_url: store.youtube_url || '',
        open_hours: store.open_hours || '',
        logo: null as File | null,
        remove_logo: false,
        new_slider_images: [] as File[],
        existing_slider_images: (store.slider_images || []) as string[],
        map_embed_url: store.map_embed_url || '',
        services: (store.services || []) as Array<{
            id?: number;
            title: string;
            description: string;
            icon: string;
        }>,
        features: (store.features || []) as Array<{
            id?: number;
            title: string;
            description: string;
            icon: string;
        }>,
        _sync_sections: true,
    });

    const handleSubmit: FormEventHandler = (e) => {
        e.preventDefault();
        post('/settings/store', {
            preserveScroll: true,
            forceFormData: true,
            onSuccess: (page) => {
                const updatedStore = (page.props as any)?.store;
                setData((prev) => ({
                    ...prev,
                    logo: null,
                    remove_logo: false,
                    new_slider_images: [],
                    existing_slider_images: Array.isArray(updatedStore?.slider_images)
                        ? updatedStore.slider_images
                        : prev.existing_slider_images,
                }));
                setNewSliderPreviews([]);
            },
        });
    };

    const handleLogoSelect = (file: File | null) => {
        setData('logo', file);
        setData('remove_logo', false);
        if (file) {
            setLogoPreview(URL.createObjectURL(file));
        }
    };

    const handleRemoveLogo = () => {
        setData('logo', null);
        setData('remove_logo', true);
        setLogoPreview(null);
    };

    const handleNewSlidersSelect = (files: FileList | null) => {
        if (!files || files.length === 0) return;
        const arr = Array.from(files);
        setData('new_slider_images', [...data.new_slider_images, ...arr]);
        setNewSliderPreviews((prev) => [...prev, ...arr.map((f) => URL.createObjectURL(f))]);
    };

    const removeNewSliderImage = (index: number) => {
        const nextFiles = [...data.new_slider_images];
        nextFiles.splice(index, 1);
        setData('new_slider_images', nextFiles);

        setNewSliderPreviews((prev) => {
            const next = [...prev];
            next.splice(index, 1);
            return next;
        });
    };

    const removeExistingSliderImage = (index: number) => {
        const nextImages = [...data.existing_slider_images];
        nextImages.splice(index, 1);
        setData('existing_slider_images', nextImages);
    };

    const addService = () => {
        setData('services', [
            ...data.services,
            { id: Date.now(), title: '', description: '', icon: 'Wrench' },
        ]);
    };

    const updateService = (index: number, field: 'title' | 'description' | 'icon', value: string) => {
        const next = data.services.map((svc, idx) =>
            idx === index ? { ...svc, [field]: value } : svc,
        );
        setData('services', next);
    };

    const removeService = (index: number) => {
        setData(
            'services',
            data.services.filter((_, idx) => idx !== index),
        );
    };

    const addFeature = () => {
        setData('features', [
            ...data.features,
            { id: Date.now(), title: '', description: '', icon: 'CheckCircle2' },
        ]);
    };

    const updateFeature = (index: number, field: 'title' | 'description' | 'icon', value: string) => {
        const next = data.features.map((feat, idx) =>
            idx === index ? { ...feat, [field]: value } : feat,
        );
        setData('features', next);
    };

    const removeFeature = (index: number) => {
        setData(
            'features',
            data.features.filter((_, idx) => idx !== index),
        );
    };

    return (
        <>
            <Head title="Pengaturan Toko" />

            <div className="flex flex-1 flex-col gap-6 p-4 md:p-6">
                <div className="mx-auto flex w-full max-w-5xl flex-col gap-6">
                    <Heading
                        title="Pengaturan Toko"
                        description="Kelola identitas, logo, kontak, dan konten halaman depan."
                    />

                <form onSubmit={handleSubmit} className="space-y-6">
                    {/* Identitas & Logo */}
                    <Card>
                        <CardHeader>
                            <CardTitle className="text-base">Identitas &amp; Logo</CardTitle>
                            <CardDescription className="text-xs">
                                Tampil di sidebar, halaman login, struk, nota PDF, dan halaman depan.
                            </CardDescription>
                        </CardHeader>
                        <CardContent className="space-y-5">
                            <div className="flex flex-col gap-4 sm:flex-row sm:items-center">
                                <div className="relative flex h-20 w-20 shrink-0 items-center justify-center overflow-hidden rounded-xl border bg-muted/40 p-2">
                                    {logoPreview ? (
                                        <img
                                            src={logoPreview}
                                            alt="Logo Toko"
                                            className="h-full w-full object-contain"
                                        />
                                    ) : (
                                        <Laptop className="h-8 w-8 text-muted-foreground/50" />
                                    )}
                                </div>

                                <div className="flex-1 space-y-2">
                                    <Label htmlFor="store_logo">Logo Toko</Label>
                                    <div className="flex flex-wrap items-center gap-2">
                                        <Input
                                            id="store_logo"
                                            type="file"
                                            accept="image/png,image/jpeg,image/jpg,image/webp,image/svg+xml"
                                            className="max-w-xs cursor-pointer"
                                            onChange={(e) => handleLogoSelect(e.target.files?.[0] || null)}
                                        />
                                        {logoPreview && (
                                            <Button
                                                type="button"
                                                variant="outline"
                                                size="sm"
                                                onClick={handleRemoveLogo}
                                                className="text-destructive hover:bg-destructive/10 hover:text-destructive"
                                            >
                                                <Trash2 className="mr-1.5 h-3.5 w-3.5" />
                                                Hapus Logo
                                            </Button>
                                        )}
                                    </div>
                                    <InputError message={errors.logo} />
                                    <p className="text-xs text-muted-foreground">
                                        Format PNG, JPG, WebP, atau SVG maksimal 2 MB. Disarankan latar transparan.
                                    </p>
                                </div>
                            </div>

                            <div className="space-y-2 border-t pt-4">
                                <Label htmlFor="store_name">
                                    Nama Toko <span className="text-destructive">*</span>
                                </Label>
                                <Input
                                    id="store_name"
                                    value={data.store_name}
                                    onChange={(e) => setData('store_name', e.target.value)}
                                    required
                                />
                                <InputError message={errors.store_name} />
                            </div>
                        </CardContent>
                    </Card>

                    {/* Hero Landing Page */}
                    <Card>
                        <CardHeader>
                            <CardTitle className="text-base">Hero &amp; Slider</CardTitle>
                            <CardDescription className="text-xs">
                                Konten utama di bagian atas halaman depan.
                            </CardDescription>
                        </CardHeader>
                        <CardContent className="space-y-4">
                            <div className="space-y-2">
                                <Label htmlFor="hero_badge">Lencana Hero</Label>
                                <Input
                                    id="hero_badge"
                                    value={data.hero_badge}
                                    onChange={(e) => setData('hero_badge', e.target.value)}
                                    placeholder="Contoh: Pusat Layanan Terpercaya di Pontianak"
                                />
                                <InputError message={errors.hero_badge} />
                            </div>

                            <div className="grid gap-4 sm:grid-cols-2">
                                <div className="space-y-2">
                                    <Label htmlFor="hero_headline">Judul Utama</Label>
                                    <Input
                                        id="hero_headline"
                                        value={data.hero_headline}
                                        onChange={(e) => setData('hero_headline', e.target.value)}
                                        placeholder="Contoh: Solusi Cerdas untuk"
                                    />
                                    <InputError message={errors.hero_headline} />
                                </div>
                                <div className="space-y-2">
                                    <Label htmlFor="hero_headline_highlight">
                                        Teks Sorotan
                                    </Label>
                                    <Input
                                        id="hero_headline_highlight"
                                        value={data.hero_headline_highlight}
                                        onChange={(e) =>
                                            setData('hero_headline_highlight', e.target.value)
                                        }
                                        placeholder="Contoh: Laptop & Servis"
                                    />
                                    <InputError message={errors.hero_headline_highlight} />
                                </div>
                            </div>

                            <div className="space-y-2">
                                <Label htmlFor="hero_description">
                                    Deskripsi Singkat
                                </Label>
                                <Textarea
                                    id="hero_description"
                                    rows={3}
                                    value={data.hero_description}
                                    onChange={(e) => setData('hero_description', e.target.value)}
                                />
                                <InputError message={errors.hero_description} />
                            </div>

                            <div className="space-y-3 border-t pt-4">
                                <Label>Gambar Slider</Label>

                                {(data.existing_slider_images.length > 0 ||
                                    newSliderPreviews.length > 0) && (
                                    <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 md:grid-cols-4">
                                        {data.existing_slider_images.map((img, i) => (
                                            <div
                                                key={`exist-${i}`}
                                                className="relative aspect-[16/10] overflow-hidden rounded-lg border bg-muted"
                                            >
                                                <img
                                                    src={img}
                                                    alt={`Slider ${i + 1}`}
                                                    className="h-full w-full object-cover"
                                                />
                                                <button
                                                    type="button"
                                                    onClick={() => removeExistingSliderImage(i)}
                                                    aria-label="Hapus slider"
                                                    className="absolute top-1.5 right-1.5 flex h-6 w-6 items-center justify-center rounded-full bg-destructive text-destructive-foreground shadow-sm hover:opacity-90"
                                                >
                                                    <X className="h-3.5 w-3.5" />
                                                </button>
                                            </div>
                                        ))}

                                        {newSliderPreviews.map((src, i) => (
                                            <div
                                                key={`new-${i}`}
                                                className="relative aspect-[16/10] overflow-hidden rounded-lg border border-primary/50 bg-muted"
                                            >
                                                <img
                                                    src={src}
                                                    alt={`Slider baru ${i + 1}`}
                                                    className="h-full w-full object-cover"
                                                />
                                                <span className="absolute bottom-1 left-1 rounded bg-primary px-1.5 py-0.5 text-xs font-medium text-primary-foreground">
                                                    Baru
                                                </span>
                                                <button
                                                    type="button"
                                                    onClick={() => removeNewSliderImage(i)}
                                                    aria-label="Batalkan slider baru"
                                                    className="absolute top-1.5 right-1.5 flex h-6 w-6 items-center justify-center rounded-full bg-destructive text-destructive-foreground shadow-sm hover:opacity-90"
                                                >
                                                    <X className="h-3.5 w-3.5" />
                                                </button>
                                            </div>
                                        ))}
                                    </div>
                                )}

                                <div className="flex flex-wrap items-center gap-2">
                                    <Input
                                        type="file"
                                        accept="image/png,image/jpeg,image/jpg,image/webp"
                                        multiple
                                        className="max-w-sm cursor-pointer"
                                        onChange={(e) => handleNewSlidersSelect(e.target.files)}
                                    />
                                    <span className="inline-flex items-center gap-1 text-xs text-muted-foreground">
                                        <ImagePlus className="h-3.5 w-3.5" />
                                        Maksimal 4 MB per gambar
                                    </span>
                                </div>
                                <InputError
                                    message={
                                        errors.new_slider_images ||
                                        Object.entries(errors).find(([key]) =>
                                            key.startsWith('new_slider_images.'),
                                        )?.[1]
                                    }
                                />
                            </div>
                        </CardContent>
                    </Card>

                    {/* Kontak, Lokasi & Google Maps */}
                    <Card>
                        <CardHeader>
                            <CardTitle className="text-base">Kontak, Lokasi &amp; Google Maps</CardTitle>
                            <CardDescription className="text-xs">
                                Digunakan di halaman depan, tombol WhatsApp booking/detail katalog, struk POS, dan nota servis PDF.
                            </CardDescription>
                        </CardHeader>
                        <CardContent className="space-y-4">
                            <div className="grid gap-4 sm:grid-cols-2">
                                <div className="space-y-2">
                                    <Label htmlFor="address">Alamat Lengkap</Label>
                                    <Input
                                        id="address"
                                        value={data.address}
                                        onChange={(e) => setData('address', e.target.value)}
                                    />
                                    <InputError message={errors.address} />
                                </div>
                                <div className="space-y-2">
                                    <Label htmlFor="open_hours">Jam Buka</Label>
                                    <Input
                                        id="open_hours"
                                        value={data.open_hours}
                                        onChange={(e) => setData('open_hours', e.target.value)}
                                    />
                                    <InputError message={errors.open_hours} />
                                </div>
                                <div className="space-y-2">
                                    <Label htmlFor="phone">Nomor Telepon / WhatsApp</Label>
                                    <Input
                                        id="phone"
                                        value={data.phone}
                                        onChange={(e) => setData('phone', e.target.value)}
                                        placeholder="+62 821-5485-3612"
                                    />
                                    <InputError message={errors.phone} />
                                </div>
                                <div className="space-y-2">
                                    <Label htmlFor="whatsapp_url">Tautan WhatsApp</Label>
                                    <Input
                                        id="whatsapp_url"
                                        value={data.whatsapp_url}
                                        onChange={(e) => setData('whatsapp_url', e.target.value)}
                                        placeholder="https://wa.me/6282154853612"
                                    />
                                    <InputError message={errors.whatsapp_url} />
                                </div>
                            </div>

                            <div className="space-y-2 border-t pt-4">
                                <Label htmlFor="map_embed_url">
                                    Embed Google Maps
                                </Label>
                                <Input
                                    id="map_embed_url"
                                    value={data.map_embed_url}
                                    onChange={(e) => setData('map_embed_url', e.target.value)}
                                    placeholder="https://www.google.com/maps/embed?..."
                                />
                                <InputError message={errors.map_embed_url} />
                            </div>
                        </CardContent>
                    </Card>

                    {/* Media Sosial */}
                    <Card>
                        <CardHeader>
                            <CardTitle className="text-base">Media Sosial</CardTitle>
                            <CardDescription className="text-xs">
                                Link akun sosial media toko yang ditampilkan pada bagian footer halaman publik.
                            </CardDescription>
                        </CardHeader>
                        <CardContent className="grid gap-4 sm:grid-cols-2">
                            <div className="space-y-2">
                                <Label htmlFor="facebook_url">Facebook URL</Label>
                                <Input
                                    id="facebook_url"
                                    value={data.facebook_url}
                                    onChange={(e) => setData('facebook_url', e.target.value)}
                                    placeholder="https://facebook.com/..."
                                />
                                <InputError message={errors.facebook_url} />
                            </div>
                            <div className="space-y-2">
                                <Label htmlFor="instagram_url">Instagram URL</Label>
                                <Input
                                    id="instagram_url"
                                    value={data.instagram_url}
                                    onChange={(e) => setData('instagram_url', e.target.value)}
                                    placeholder="https://instagram.com/..."
                                />
                                <InputError message={errors.instagram_url} />
                            </div>
                            <div className="space-y-2">
                                <Label htmlFor="tiktok_url">TikTok URL</Label>
                                <Input
                                    id="tiktok_url"
                                    value={data.tiktok_url}
                                    onChange={(e) => setData('tiktok_url', e.target.value)}
                                    placeholder="https://tiktok.com/@..."
                                />
                                <InputError message={errors.tiktok_url} />
                            </div>
                            <div className="space-y-2">
                                <Label htmlFor="youtube_url">YouTube URL</Label>
                                <Input
                                    id="youtube_url"
                                    value={data.youtube_url}
                                    onChange={(e) => setData('youtube_url', e.target.value)}
                                    placeholder="https://youtube.com/..."
                                />
                                <InputError message={errors.youtube_url} />
                            </div>
                        </CardContent>
                    </Card>

                    {/* Daftar Layanan */}
                    <Card>
                        <CardHeader>
                            <div className="flex flex-wrap items-center justify-between gap-2">
                                <div>
                                    <CardTitle className="text-base">Daftar Layanan</CardTitle>
                                    <CardDescription className="text-xs">
                                        Layanan utama yang ditampilkan di halaman depan.
                                    </CardDescription>
                                </div>
                                <Button type="button" onClick={addService} variant="outline" size="sm">
                                    <Plus className="mr-1.5 h-4 w-4" />
                                    Tambah Layanan
                                </Button>
                            </div>
                        </CardHeader>
                        <CardContent className="space-y-4">
                            {data.services.map((svc, index) => (
                                <div
                                    key={svc.id || index}
                                    className="relative grid gap-4 rounded-xl border bg-muted/30 p-4"
                                >
                                    <Button
                                        type="button"
                                        variant="ghost"
                                        size="icon"
                                        className="absolute top-2 right-2 h-8 w-8 text-destructive hover:bg-destructive/10 hover:text-destructive"
                                        onClick={() => removeService(index)}
                                        aria-label="Hapus layanan"
                                    >
                                        <Trash2 className="h-4 w-4" />
                                    </Button>
                                    <div className="grid gap-4 pr-8 sm:grid-cols-2">
                                        <div className="space-y-2">
                                            <Label>Judul Layanan</Label>
                                            <Input
                                                value={svc.title}
                                                onChange={(e) =>
                                                    updateService(index, 'title', e.target.value)
                                                }
                                                placeholder="Contoh: Servis Hardware & Software"
                                            />
                                        </div>
                                        <div className="space-y-2">
                                            <Label>Ikon Layanan</Label>
                                            <Select
                                                value={
                                                    ICON_OPTIONS.some((o) => o.name === svc.icon)
                                                        ? svc.icon
                                                        : 'Wrench'
                                                }
                                                onValueChange={(val) =>
                                                    updateService(index, 'icon', val)
                                                }
                                            >
                                                <SelectTrigger className="bg-background">
                                                    <SelectValue placeholder="Pilih ikon" />
                                                </SelectTrigger>
                                                <SelectContent>
                                                    {ICON_OPTIONS.map(({ name, label, Icon }) => (
                                                        <SelectItem key={name} value={name}>
                                                            <span className="flex items-center gap-2">
                                                                <Icon className="h-4 w-4 text-primary" />
                                                                {label}
                                                            </span>
                                                        </SelectItem>
                                                    ))}
                                                </SelectContent>
                                            </Select>
                                        </div>
                                    </div>
                                    <div className="space-y-2">
                                        <Label>Deskripsi</Label>
                                        <Textarea
                                            rows={2}
                                            value={svc.description}
                                            onChange={(e) =>
                                                updateService(index, 'description', e.target.value)
                                            }
                                        />
                                    </div>
                                </div>
                            ))}
                            {data.services.length === 0 && (
                                <p className="py-4 text-center text-sm text-muted-foreground">
                                    Belum ada layanan yang ditambahkan.
                                </p>
                            )}
                        </CardContent>
                    </Card>

                    {/* Keunggulan */}
                    <Card>
                        <CardHeader>
                            <div className="flex flex-wrap items-center justify-between gap-2">
                                <div>
                                    <CardTitle className="text-base">
                                        Keunggulan Toko
                                    </CardTitle>
                                    <CardDescription className="text-xs">
                                        Poin keunggulan yang ditampilkan di halaman depan.
                                    </CardDescription>
                                </div>
                                <Button type="button" onClick={addFeature} variant="outline" size="sm">
                                    <Plus className="mr-1.5 h-4 w-4" />
                                    Tambah Keunggulan
                                </Button>
                            </div>
                        </CardHeader>
                        <CardContent className="space-y-4">
                            {data.features.map((feat, index) => (
                                <div
                                    key={feat.id || index}
                                    className="relative grid gap-4 rounded-xl border bg-muted/30 p-4"
                                >
                                    <Button
                                        type="button"
                                        variant="ghost"
                                        size="icon"
                                        className="absolute top-2 right-2 h-8 w-8 text-destructive hover:bg-destructive/10 hover:text-destructive"
                                        onClick={() => removeFeature(index)}
                                        aria-label="Hapus keunggulan"
                                    >
                                        <Trash2 className="h-4 w-4" />
                                    </Button>
                                    <div className="grid gap-4 pr-8 sm:grid-cols-2">
                                        <div className="space-y-2">
                                            <Label>Judul Keunggulan</Label>
                                            <Input
                                                value={feat.title}
                                                onChange={(e) =>
                                                    updateFeature(index, 'title', e.target.value)
                                                }
                                                placeholder="Contoh: Teknisi Berpengalaman"
                                            />
                                        </div>
                                        <div className="space-y-2">
                                            <Label>Ikon Keunggulan</Label>
                                            <Select
                                                value={
                                                    ICON_OPTIONS.some((o) => o.name === feat.icon)
                                                        ? feat.icon
                                                        : 'CheckCircle2'
                                                }
                                                onValueChange={(val) =>
                                                    updateFeature(index, 'icon', val)
                                                }
                                            >
                                                <SelectTrigger className="bg-background">
                                                    <SelectValue placeholder="Pilih ikon" />
                                                </SelectTrigger>
                                                <SelectContent>
                                                    {ICON_OPTIONS.map(({ name, label, Icon }) => (
                                                        <SelectItem key={name} value={name}>
                                                            <span className="flex items-center gap-2">
                                                                <Icon className="h-4 w-4 text-primary" />
                                                                {label}
                                                            </span>
                                                        </SelectItem>
                                                    ))}
                                                </SelectContent>
                                            </Select>
                                        </div>
                                    </div>
                                    <div className="space-y-2">
                                        <Label>Deskripsi</Label>
                                        <Textarea
                                            rows={2}
                                            value={feat.description}
                                            onChange={(e) =>
                                                updateFeature(index, 'description', e.target.value)
                                            }
                                        />
                                    </div>
                                </div>
                            ))}
                            {data.features.length === 0 && (
                                <p className="py-4 text-center text-sm text-muted-foreground">
                                    Belum ada keunggulan yang ditambahkan.
                                </p>
                            )}
                        </CardContent>
                    </Card>

                    <div className="flex justify-end pb-4">
                        <Button type="submit" disabled={processing} className="min-w-[170px]">
                            {processing ? (
                                <>
                                    <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                                    Menyimpan...
                                </>
                            ) : (
                                <>
                                    <Save className="mr-2 h-4 w-4" />
                                    Simpan Pengaturan
                                </>
                            )}
                        </Button>
                    </div>
                </form>
                </div>
            </div>
        </>
    );
}

StoreSettings.layout = {
    breadcrumbs: [
        {
            title: 'Pengaturan Toko',
            href: '/settings/store',
        },
    ],
};
