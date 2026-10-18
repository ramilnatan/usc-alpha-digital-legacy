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
  displayName: 'Engr. Ramil V. Natan',
  displayNameIsPlaceholder: false,
  foundingDetail: 'Founding date: September 12, 1990',
  portraitPath: null,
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
    displayName: 'Pioneer name to be supplied',
    displayNameIsPlaceholder: true,
    foundingDetail: null,
    portraitPath: null,
    portraitAlt: 'Portrait of the first USC Alpha Pioneer (name to be supplied)',
    messageHeading: 'Message',
    message: null,
    messagePlaceholder:
      "This Pioneer's message will appear here once it has been supplied and approved.",
  },
  {
    id: 'pioneer-02',
    roleLabel: 'Pioneer 02',
    displayName: 'Pioneer name to be supplied',
    displayNameIsPlaceholder: true,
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
    displayName: 'Pioneer name to be supplied',
    displayNameIsPlaceholder: true,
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
    displayName: 'Pioneer name to be supplied',
    displayNameIsPlaceholder: true,
    foundingDetail: null,
    portraitPath: null,
    portraitAlt: 'Portrait of the fourth USC Alpha Pioneer (name to be supplied)',
    messageHeading: 'Message',
    message: null,
    messagePlaceholder:
      "This Pioneer's message will appear here once it has been supplied and approved.",
  },
];
