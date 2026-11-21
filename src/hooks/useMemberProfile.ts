import { useCallback, useEffect, useState } from 'react';
import { supabase } from '@/lib/supabase';

export interface MemberProfileRecord {
  member_id: string;
  first_name: string;
  middle_name: string | null;
  last_name: string;
  suffix: string | null;
  membership_type: string;
  membership_year: number;
  membership_month: number | null;
  original_chapter: string | null;
  date_of_birth: string | null;
  current_address_line1: string | null;
  current_address_line2: string | null;
  current_locality: string | null;
  current_city_municipality: string | null;
  current_province_state: string | null;
  current_postal_code: string | null;
  current_country: string | null;
  permanent_address_line1: string | null;
  permanent_address_line2: string | null;
  permanent_locality: string | null;
  permanent_city_municipality: string | null;
  permanent_province_state: string | null;
  permanent_postal_code: string | null;
  permanent_country: string | null;
  mobile_number: string | null;
  contact_email: string | null;
  primary_communication_channel: string | null;
  current_photo_storage_path: string | null;
}

export interface MemberProfessionalProfile {
  profession: string | null;
  company_organization: string | null;
  show_in_directory: boolean;
  willing_to_help_with_jobs: boolean;
}

export interface MemberProfileFormValues {
  date_of_birth: string;
  current_address_line1: string;
  current_address_line2: string;
  current_locality: string;
  current_city_municipality: string;
  current_province_state: string;
  current_postal_code: string;
  current_country: string;
  permanent_address_line1: string;
  permanent_address_line2: string;
  permanent_locality: string;
  permanent_city_municipality: string;
  permanent_province_state: string;
  permanent_postal_code: string;
  permanent_country: string;
  mobile_number: string;
  contact_email: string;
  primary_communication_channel: string;
}

export interface MemberProfessionalProfileFormValues {
  profession: string;
  company_organization: string;
  show_in_directory: boolean;
  willing_to_help_with_jobs: boolean;
}

const EMPTY_PROFESSIONAL_PROFILE: MemberProfessionalProfile = {
  profession: null,
  company_organization: null,
  show_in_directory: false,
  willing_to_help_with_jobs: false,
};

function firstRow<T>(data: unknown): T | null {
  if (Array.isArray(data)) {
    return (data[0] ?? null) as T | null;
  }

  if (data && typeof data === 'object') {
    return data as T;
  }

  return null;
}

function getErrorMessage(error: unknown): string {
  if (error instanceof Error) return error.message;
  return 'An unexpected error occurred. Please try again.';
}

export function toMemberProfileFormValues(
  profile: MemberProfileRecord,
): MemberProfileFormValues {
  return {
    date_of_birth: profile.date_of_birth ?? '',
    current_address_line1: profile.current_address_line1 ?? '',
    current_address_line2: profile.current_address_line2 ?? '',
    current_locality: profile.current_locality ?? '',
    current_city_municipality: profile.current_city_municipality ?? '',
    current_province_state: profile.current_province_state ?? '',
    current_postal_code: profile.current_postal_code ?? '',
    current_country: profile.current_country ?? '',
    permanent_address_line1: profile.permanent_address_line1 ?? '',
    permanent_address_line2: profile.permanent_address_line2 ?? '',
    permanent_locality: profile.permanent_locality ?? '',
    permanent_city_municipality: profile.permanent_city_municipality ?? '',
    permanent_province_state: profile.permanent_province_state ?? '',
    permanent_postal_code: profile.permanent_postal_code ?? '',
    permanent_country: profile.permanent_country ?? '',
    mobile_number: profile.mobile_number ?? '',
    contact_email: profile.contact_email ?? '',
    primary_communication_channel:
      profile.primary_communication_channel ?? '',
  };
}

export function toMemberProfessionalProfileFormValues(
  profile: MemberProfessionalProfile,
): MemberProfessionalProfileFormValues {
  return {
    profession: profile.profession ?? '',
    company_organization: profile.company_organization ?? '',
    show_in_directory: profile.show_in_directory,
    willing_to_help_with_jobs: profile.willing_to_help_with_jobs,
  };
}

export function useMemberProfile() {
  const [profile, setProfile] = useState<MemberProfileRecord | null>(null);
  const [professionalProfile, setProfessionalProfile] =
    useState<MemberProfessionalProfile>(EMPTY_PROFESSIONAL_PROFILE);

  const [isLoading, setIsLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);

  const [isSavingProfile, setIsSavingProfile] = useState(false);
  const [profileSaveError, setProfileSaveError] = useState<string | null>(null);

  const [isSavingProfessionalProfile, setIsSavingProfessionalProfile] =
    useState(false);
  const [professionalSaveError, setProfessionalSaveError] =
    useState<string | null>(null);

  const refresh = useCallback(async (): Promise<void> => {
    setIsLoading(true);
    setLoadError(null);

    try {
      const [profileResult, professionalResult] = await Promise.all([
        supabase.rpc('get_my_member_profile'),
        supabase.rpc('get_my_member_professional_profile'),
      ]);

      if (profileResult.error) {
        throw new Error(profileResult.error.message);
      }

      if (professionalResult.error) {
        throw new Error(professionalResult.error.message);
      }

      const loadedProfile = firstRow<MemberProfileRecord>(
        profileResult.data,
      );

      if (!loadedProfile) {
        throw new Error(
          'Your active USC Alpha Member profile could not be found.',
        );
      }

      const loadedProfessionalProfile =
        firstRow<MemberProfessionalProfile>(professionalResult.data);

      setProfile(loadedProfile);
      setProfessionalProfile(
        loadedProfessionalProfile ?? EMPTY_PROFESSIONAL_PROFILE,
      );
    } catch (error) {
      setLoadError(getErrorMessage(error));
    } finally {
      setIsLoading(false);
    }
  }, []);

  useEffect(() => {
    void refresh();
  }, [refresh]);

  const saveMemberProfile = useCallback(
    async (values: MemberProfileFormValues): Promise<boolean> => {
      setIsSavingProfile(true);
      setProfileSaveError(null);

      try {
        const { data, error } = await supabase.rpc(
          'update_my_member_profile',
          {
            p_date_of_birth: values.date_of_birth || null,
            p_current_address_line1: values.current_address_line1,
            p_current_address_line2: values.current_address_line2,
            p_current_locality: values.current_locality,
            p_current_city_municipality: values.current_city_municipality,
            p_current_province_state: values.current_province_state,
            p_current_postal_code: values.current_postal_code,
            p_current_country: values.current_country,
            p_permanent_address_line1: values.permanent_address_line1,
            p_permanent_address_line2: values.permanent_address_line2,
            p_permanent_locality: values.permanent_locality,
            p_permanent_city_municipality: values.permanent_city_municipality,
            p_permanent_province_state: values.permanent_province_state,
            p_permanent_postal_code: values.permanent_postal_code,
            p_permanent_country: values.permanent_country,
            p_mobile_number: values.mobile_number,
            p_contact_email: values.contact_email,
            p_primary_communication_channel:
              values.primary_communication_channel || null,
          },
        );

        if (error) {
          throw new Error(error.message);
        }

        const updatedProfile = firstRow<MemberProfileRecord>(data);

        if (!updatedProfile) {
          throw new Error(
            'The profile update completed without returning a Member record. Please refresh and verify your information.',
          );
        }

        setProfile(updatedProfile);
        return true;
      } catch (error) {
        setProfileSaveError(getErrorMessage(error));
        return false;
      } finally {
        setIsSavingProfile(false);
      }
    },
    [],
  );

  const saveProfessionalProfile = useCallback(
    async (
      values: MemberProfessionalProfileFormValues,
    ): Promise<boolean> => {
      setIsSavingProfessionalProfile(true);
      setProfessionalSaveError(null);

      try {
        const { data, error } = await supabase.rpc(
          'update_my_member_professional_profile',
          {
            p_profession: values.profession,
            p_company_organization: values.company_organization,
            p_show_in_directory: values.show_in_directory,
            p_willing_to_help_with_jobs:
              values.willing_to_help_with_jobs,
          },
        );

        if (error) {
          throw new Error(error.message);
        }

        const updatedProfile =
          firstRow<MemberProfessionalProfile>(data);

        if (!updatedProfile) {
          throw new Error(
            'The career update completed without returning a profile. Please refresh and verify your information.',
          );
        }

        setProfessionalProfile(updatedProfile);
        return true;
      } catch (error) {
        setProfessionalSaveError(getErrorMessage(error));
        return false;
      } finally {
        setIsSavingProfessionalProfile(false);
      }
    },
    [],
  );

  return {
    profile,
    professionalProfile,
    isLoading,
    loadError,
    isSavingProfile,
    profileSaveError,
    isSavingProfessionalProfile,
    professionalSaveError,
    refresh,
    saveMemberProfile,
    saveProfessionalProfile,
  };
}