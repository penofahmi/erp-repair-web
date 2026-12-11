import { Head, Link, router } from '@inertiajs/react';
import { ArrowLeft, Laptop } from 'lucide-react';
import { ProductForm } from '@/components/inventory/products/product-form';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import Heading from '@/components/ui/heading';
import type { Product } from '@/types/product';

interface ProductFormPageProps {
    mode: 'create' | 'edit';
    product: Product | null;
}

export default function ProductFormPage({ mode, product }: ProductFormPageProps) {
    const isEdit = mode === 'edit' && product !== null;
    const title = isEdit ? `Edit Produk — ${product.name}` : 'Tambah Unit Laptop Baru';

    return (
        <>
            <Head title={title} />

            <div className="mx-auto flex w-full max-w-5xl flex-1 flex-col gap-6 p-4 md:p-6">
                <div className="flex flex-col justify-between gap-4 border-b pb-4 sm:flex-row sm:items-center">
                    <div className="space-y-1">
                        <Button variant="ghost" size="sm" asChild className="-ml-2 h-8 px-2">
                            <Link href="/inventory/products">
                                <ArrowLeft className="mr-1 h-4 w-4" />
                                Kembali ke Katalog Produk
                            </Link>
                        </Button>
                        <Heading
                            title={title}
                            description="Lengkapi spesifikasi unit, harga beli/jual, masa garansi, catatan kondisi, serta galeri multi-foto dalam tampilan halaman penuh."
                        />
                    </div>
                </div>

                <Card>
                    <CardHeader className="border-b bg-muted/25">
                        <CardTitle className="flex items-center gap-2 text-base">
                            <Laptop className="h-4 w-4 text-primary" />
                            {isEdit ? 'Informasi & Galeri Unit' : 'Formulir Unit Laptop Baru'}
                        </CardTitle>
                        <CardDescription className="text-xs">
                            Anda dapat mengunggah hingga 8 foto unit, melakukan cropping, dan menetapkan foto utama katalog.
                        </CardDescription>
                    </CardHeader>
                    <CardContent className="p-4 sm:p-6">
                        <ProductForm
                            key={product?.id ?? 'create'}
                            product={product ?? undefined}
                            onCancel={() => router.visit('/inventory/products')}
                        />
                    </CardContent>
                </Card>
            </div>
        </>
    );
}

ProductFormPage.layout = (props: ProductFormPageProps) => {
    const isEdit = props?.mode === 'edit';

    return {
        breadcrumbs: [
            { title: 'Stok & Inventaris', href: '/inventory/products' },
            { title: 'Katalog Produk', href: '/inventory/products' },
            {
                title: isEdit ? 'Edit Unit' : 'Tambah Unit',
                href:
                    isEdit && props?.product
                        ? `/inventory/products/${props.product.id}/edit`
                        : '/inventory/products/create',
            },
        ],
    };
};
