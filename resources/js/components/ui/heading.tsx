import { cn } from '@/lib/utils';

export default function Heading({
    title,
    description,
    variant = 'default',
    className,
}: {
    title: string;
    description?: string;
    variant?: 'default' | 'small';
    className?: string;
}) {
    return (
        <header className={cn(variant === 'small' ? 'space-y-0.5' : 'space-y-1', className)}>
            <h2
                className={
                    variant === 'small'
                        ? 'text-base font-semibold tracking-tight text-foreground'
                        : 'text-xl font-semibold tracking-tight text-foreground'
                }
            >
                {title}
            </h2>
            {description && (
                <p className="text-sm leading-relaxed text-muted-foreground">{description}</p>
            )}
        </header>
    );
}
