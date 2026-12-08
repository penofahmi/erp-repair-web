import { Form, Head, useForm } from '@inertiajs/react';
import { CheckCircle2, Loader2, ShieldCheck } from 'lucide-react';
import { type FormEventHandler, useEffect, useRef, useState } from 'react';
import TwoFactorRecoveryCodes from '@/components/dashboard/two-factor-recovery-codes';
import TwoFactorSetupModal from '@/components/dashboard/two-factor-setup-modal';
import Heading from '@/components/ui/heading';
import InputError from '@/components/ui/input-error';
import PasswordInput from '@/components/ui/password-input';
import { Button } from '@/components/ui/button';
import { Label } from '@/components/ui/label';
import { useTwoFactorAuth } from '@/hooks/use-two-factor-auth';
import { edit } from '@/routes/security';
import { disable, enable } from '@/routes/two-factor';

type Props = {
    canManageTwoFactor?: boolean;
    requiresConfirmation?: boolean;
    twoFactorEnabled?: boolean;
};

export default function Security({
    canManageTwoFactor = false,
    requiresConfirmation = false,
    twoFactorEnabled = false,
}: Props) {
    const passwordInput = useRef<HTMLInputElement>(null);
    const currentPasswordInput = useRef<HTMLInputElement>(null);

    const {
        data,
        setData,
        put,
        errors: passwordErrors,
        processing: updatingPassword,
        recentlySuccessful,
        reset,
    } = useForm({
        current_password: '',
        password: '',
        password_confirmation: '',
    });

    const handleUpdatePassword: FormEventHandler = (e) => {
        e.preventDefault();

        put('/settings/password', {
            preserveScroll: true,
            onSuccess: () => {
                reset();
            },
            onError: (errs) => {
                if (errs.password) {
                    reset('password', 'password_confirmation');
                    passwordInput.current?.focus();
                }

                if (errs.current_password) {
                    reset('current_password');
                    currentPasswordInput.current?.focus();
                }
            },
        });
    };

    const {
        qrCodeSvg,
        hasSetupData,
        manualSetupKey,
        clearSetupData,
        clearTwoFactorAuthData,
        fetchSetupData,
        recoveryCodesList,
        fetchRecoveryCodes,
        errors,
    } = useTwoFactorAuth();
    const [showSetupModal, setShowSetupModal] = useState<boolean>(false);
    const prevTwoFactorEnabled = useRef(twoFactorEnabled);

    useEffect(() => {
        if (prevTwoFactorEnabled.current && !twoFactorEnabled) {
            clearTwoFactorAuthData();
        }

        prevTwoFactorEnabled.current = twoFactorEnabled;
    }, [twoFactorEnabled, clearTwoFactorAuthData]);

    return (
        <>
            <Head title="Pengaturan Keamanan" />

            <h1 className="sr-only">Pengaturan Keamanan</h1>

            <div className="max-w-xl space-y-6">
                <Heading
                    variant="small"
                    title="Update Password"
                    description="Perbarui password akun Anda secara berkala (minimal 8 karakter) untuk menjaga keamanan akun."
                />

                <form onSubmit={handleUpdatePassword} className="space-y-5">
                    <div className="grid gap-2">
                        <Label htmlFor="current_password">
                            Password saat ini
                        </Label>

                        <PasswordInput
                            id="current_password"
                            ref={currentPasswordInput}
                            name="current_password"
                            value={data.current_password}
                            onChange={(e) => setData('current_password', e.target.value)}
                            className="mt-1 block w-full"
                            autoComplete="current-password"
                            placeholder="Masukkan password saat ini"
                            required
                        />

                        <InputError message={passwordErrors.current_password} />
                    </div>

                    <div className="grid gap-2">
                        <Label htmlFor="password">Password baru</Label>

                        <PasswordInput
                            id="password"
                            ref={passwordInput}
                            name="password"
                            value={data.password}
                            onChange={(e) => setData('password', e.target.value)}
                            className="mt-1 block w-full"
                            autoComplete="new-password"
                            placeholder="Minimal 8 karakter"
                            minLength={8}
                            required
                        />

                        <InputError message={passwordErrors.password} />
                    </div>

                    <div className="grid gap-2">
                        <Label htmlFor="password_confirmation">
                            Konfirmasi password baru
                        </Label>

                        <PasswordInput
                            id="password_confirmation"
                            name="password_confirmation"
                            value={data.password_confirmation}
                            onChange={(e) => setData('password_confirmation', e.target.value)}
                            className="mt-1 block w-full"
                            autoComplete="new-password"
                            placeholder="Ulangi password baru"
                            minLength={8}
                            required
                        />

                        <InputError message={passwordErrors.password_confirmation} />
                    </div>

                    <div className="flex items-center gap-4">
                        <Button
                            type="submit"
                            disabled={updatingPassword}
                            data-test="update-password-button"
                        >
                            {updatingPassword && (
                                <Loader2 className="mr-1.5 h-4 w-4 animate-spin" />
                            )}
                            {updatingPassword ? 'Menyimpan...' : 'Simpan Password'}
                        </Button>

                        {recentlySuccessful && (
                            <span className="inline-flex items-center gap-1.5 text-sm font-medium text-emerald-600 dark:text-emerald-400">
                                <CheckCircle2 className="h-4 w-4" />
                                Password berhasil diperbarui.
                            </span>
                        )}
                    </div>
                </form>
            </div>

            {canManageTwoFactor && (
                <div className="space-y-6">
                    <Heading
                        variant="small"
                        title="Two-factor authentication"
                        description="Mengaktifkan two-factor authentication untuk meningkatkan keamanan akun Anda"
                    />
                    {twoFactorEnabled ? (
                        <div className="flex flex-col items-start justify-start space-y-4">
                            <p className="text-sm text-muted-foreground">
                                Anda akan diminta untuk memasukkan pin aman dan acak
                                selama proses login, yang dapat Anda dapatkan dari
                                aplikasi yang mendukung TOTP di ponsel Anda.
                            </p>

                            <div className="relative inline">
                                <Form {...disable.form()}>
                                    {({ processing }) => (
                                        <Button
                                            variant="destructive"
                                            type="submit"
                                            disabled={processing}
                                        >
                                            Disable 2FA
                                        </Button>
                                    )}
                                </Form>
                            </div>

                            <TwoFactorRecoveryCodes
                                recoveryCodesList={recoveryCodesList}
                                fetchRecoveryCodes={fetchRecoveryCodes}
                                errors={errors}
                            />
                        </div>
                    ) : (
                        <div className="flex flex-col items-start justify-start space-y-4">
                            <p className="text-sm text-muted-foreground">
                                Ketika Anda mengaktifkan two-factor authentication, Anda
                                akan diminta untuk memasukkan pin aman selama proses login.
                                Pin ini dapat diperoleh dari aplikasi yang mendukung TOTP
                                di ponsel Anda.
                            </p>

                            <div>
                                {hasSetupData ? (
                                    <Button
                                        onClick={() => setShowSetupModal(true)}
                                    >
                                        <ShieldCheck />
                                        Lanjutkan setup
                                    </Button>
                                ) : (
                                    <Form
                                        {...enable.form()}
                                        onSuccess={() =>
                                            setShowSetupModal(true)
                                        }
                                    >
                                        {({ processing }) => (
                                            <Button
                                                type="submit"
                                                disabled={processing}
                                            >
                                                Enable 2FA
                                            </Button>
                                        )}
                                    </Form>
                                )}
                            </div>
                        </div>
                    )}

                    <TwoFactorSetupModal
                        isOpen={showSetupModal}
                        onClose={() => setShowSetupModal(false)}
                        requiresConfirmation={requiresConfirmation}
                        twoFactorEnabled={twoFactorEnabled}
                        qrCodeSvg={qrCodeSvg}
                        manualSetupKey={manualSetupKey}
                        clearSetupData={clearSetupData}
                        fetchSetupData={fetchSetupData}
                        errors={errors}
                    />
                </div>
            )}
        </>
    );
}

Security.layout = {
    breadcrumbs: [
        {
            title: 'Pengaturan Keamanan',
            href: edit(),
        },
    ],
};
