import { Form, Head, Link } from '@inertiajs/react';
import InputError from '@/components/ui/input-error';
import PasswordInput from '@/components/ui/password-input';
import { Button } from '@/components/ui/button';
import { Label } from '@/components/ui/label';
import { Spinner } from '@/components/ui/spinner';
import { store } from '@/routes/password/confirm';
import { edit as editProfile } from '@/routes/profile';

export default function ConfirmPassword() {
    return (
        <>
            <Head title="Konfirmasi Password" />

            <Form
                {...store.form()}
                resetOnSuccess={['password']}
                resetOnError={['password']}
            >
                {({ processing, errors }) => (
                    <div className="space-y-6">
                        <div className="grid gap-2">
                            <Label htmlFor="password">Password Saat Ini</Label>
                            <PasswordInput
                                id="password"
                                name="password"
                                placeholder="Masukkan password Anda"
                                autoComplete="current-password"
                                autoFocus
                                required
                            />

                            <InputError message={errors.password} />
                        </div>

                        <div className="flex flex-col gap-3">
                            <Button
                                type="submit"
                                className="w-full"
                                disabled={processing}
                                data-test="confirm-password-button"
                            >
                                {processing && <Spinner />}
                                Konfirmasi Password
                            </Button>
                            <Button
                                type="button"
                                variant="outline"
                                className="w-full"
                                asChild
                                disabled={processing}
                            >
                                <Link href={editProfile()}>Kembali ke Profil</Link>
                            </Button>
                        </div>
                    </div>
                )}
            </Form>
        </>
    );
}

ConfirmPassword.layout = {
    title: 'Konfirmasi Password Anda',
    description:
        'Ini adalah area keamanan akun. Silakan konfirmasi password Anda sebelum melanjutkan.',
};
