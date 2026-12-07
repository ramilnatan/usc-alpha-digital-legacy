import { useEffect, useState } from 'react';
import MemberAccessModal from '@/components/MemberAccessModal';
import { useAdminAuth } from '@/hooks/useAdminAuth';
import { useMemberAuth } from '@/hooks/useMemberAuth';

function MemberAccessFlow() {
  const { status, signIn, register, resendSignupConfirmation, requestPasswordReset } = useMemberAuth();
  const { signIn: adminSignIn } = useAdminAuth();
  const [isAdministratorMode, setIsAdministratorMode] = useState(false);

  useEffect(() => {
    const currentRoute = window.location.hash
      .replace(/^#/, '')
      .split('?')[0]
      .split('/')[0];

    if (
      status === 'authorized' &&
      currentRoute === 'login' &&
      !isAdministratorMode
    ) {
      window.location.hash = 'member';
    }
  }, [status, isAdministratorMode]);

  return (
    <MemberAccessModal
      onAdminModeChange={setIsAdministratorMode}
      onAdminSignIn={adminSignIn}
      onAdminAuthenticated={() => {
        window.location.hash = 'private';
      }}
      onClose={() => {
        window.location.hash = '';
      }}
      onAuthenticated={() => {
        window.location.hash = 'member';
      }}
      onSignIn={signIn}
      onRequestPasswordReset={requestPasswordReset}
      onResendSignupConfirmation={resendSignupConfirmation}
      onRegister={register}
    />
  );
}

export default MemberAccessFlow;