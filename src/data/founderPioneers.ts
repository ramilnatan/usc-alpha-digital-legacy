import founderPortrait from '@/assets/images/Founder.png';
import pioneer1Portrait from '@/assets/images/Pioneer_1.jpeg';
import pioneer4Portrait from '@/assets/images/Pioneer_4.jpeg';

export type ProfileContent = {
  id: string;
  roleLabel: string;
  displayName: string;
  displayNameIsPlaceholder: boolean;
  foundingDetail: string | null;
  portraitPath: string | null;
  portraitAlt: string;
  messageHeading: string;
  message: string | null;
  messagePlaceholder: string;
};

export const founderProfile: ProfileContent = {
  id: 'founder',
  roleLabel: 'Founder / Organizer',
  displayName: 'Brod. Engr. Ramil Villegas Natan',
  displayNameIsPlaceholder: false,
  foundingDetail: 'Founding date: September 12, 1990',
  portraitPath: founderPortrait,
  portraitAlt: 'Portrait of Engr. Ramil V. Natan, Founder and Organizer of USC Alpha',
  messageHeading: "Founder's Message",
  message: null,
  messagePlaceholder:
    "The Founder's Message will appear here once it has been supplied and approved.",
};

export const pioneerProfiles: ProfileContent[] = [
  {
    id: 'pioneer-01',
    roleLabel: 'Pioneer 01',
    displayName: 'Brod. Edward "Ewa" Mosot',
    displayNameIsPlaceholder: false,
    foundingDetail: null,
    portraitPath: pioneer1Portrait,
    portraitAlt: 'Portrait of the first USC Alpha Pioneer (name to be supplied)',
    messageHeading: 'Message',
    message: null,
    messagePlaceholder:
      "This Pioneer's message will appear here once it has been supplied and approved.",
  },
  {
    id: 'pioneer-02',
    roleLabel: 'Pioneer 02',
    displayName: 'Brod. Engr. Clark Algallar',
    displayNameIsPlaceholder: false,
    foundingDetail: null,
    portraitPath: null,
    portraitAlt: 'Portrait of the second USC Alpha Pioneer (name to be supplied)',
    messageHeading: 'Message',
    message: null,
    messagePlaceholder:
      "This Pioneer's message will appear here once it has been supplied and approved.",
  },
  {
    id: 'pioneer-03',
    roleLabel: 'Pioneer 03',
    displayName: 'Brod. Dondon Oberes',
    displayNameIsPlaceholder: false,
    foundingDetail: null,
    portraitPath: null,
    portraitAlt: 'Portrait of the third USC Alpha Pioneer (name to be supplied)',
    messageHeading: 'Message',
    message: null,
    messagePlaceholder:
      "This Pioneer's message will appear here once it has been supplied and approved.",
  },
  {
    id: 'pioneer-04',
    roleLabel: 'Pioneer 04',
    displayName: 'Brod. Engr. Neil Banzon Meting',
    displayNameIsPlaceholder: false,
    foundingDetail: null,
    portraitPath: pioneer4Portrait,
    portraitAlt: 'Portrait of the fourth USC Alpha Pioneer (name to be supplied)',
    messageHeading: 'Message',
    message: null,
    messagePlaceholder:
      "This Pioneer's message will appear here once it has been supplied and approved.",
  },
];
