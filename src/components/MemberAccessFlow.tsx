import { useEffect } from 'react';
import MemberAccessModal from '@/components/MemberAccessModal';
import { useMemberAuth } from '@/hooks/useMemberAuth';

function MemberAccessFlow() {
  const { status, signIn, register, requestPasswordReset, signOut } = useMemberAuth();

  const handleAdministratorAccess = async () => {
    const signedOut = await signOut();

    if (!signedOut) {
      return {
        ok: false,
        error: 'We could not confirm that this browser session was signed out. Please try again.',
      };
    }

    window.location.hash = 'private';
    return { ok: true, error: null };
  };

  useEffect(() => {
    const currentRoute = window.location.hash
      .replace(/^#/, '')
      .split('?')[0]
      .split('/')[0];

    if (status === 'authorized' && currentRoute === 'login') {
      window.location.hash = 'member';
    }
  }, [status]);

  return (
    <MemberAccessModal
      onAdministratorAccess={handleAdministratorAccess}
      onClose={() => {
        window.location.hash = '';
      }}
      onAuthenticated={() => {
        window.location.hash = 'member';
      }}
      onSignIn={signIn}
      onRequestPasswordReset={requestPasswordReset}
      onRegister={register}
    />
  );
}

export default MemberAccessFlow;